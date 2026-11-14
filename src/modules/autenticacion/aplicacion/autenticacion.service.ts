import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, estado_cuenta, type cuenta_usuario, type persona, type rol } from '@prisma/client';
import bcrypt from 'bcrypt';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { MailService } from '../../../common/mail/mail.service.js';
import { AuditoriaService } from '../../auditoria/aplicacion/auditoria.service.js';
import { PREFIJO_IPV4_EN_IPV6 } from '../../auditoria/auditoria.constants.js';
import { GRACIA_EXTENSION_SEGUNDOS, MAX_EXTENSIONES_SESION } from '../autenticacion.constants.js';
import { ResultadoAuditoria } from '../../auditoria/dominio/registro-auditoria.types.js';
import { RevocacionTokens } from './revocacion-tokens.js';
import type { SesionToken } from '../../../common/types/usuario-autenticado.js';
import {
  RepositorioCuentas,
  type CuentaConRelaciones,
} from '../dominio/puertos/repositorio-cuentas.js';
import {
  CambioContrasenaResponse,
  CredencialesApoderadoResponse,
  CredencialesPersonaResponse,
  JwtPayload,
  LoginResponse,
  UsuarioAutenticado,
} from '../dominio/autenticacion.types.js';
import {
  BCRYPT_ROUNDS,
  MAX_INTENTOS_FALLIDOS,
  MINUTOS_BLOQUEO,
} from '../autenticacion.constants.js';
import { GenerarCredencialesApoderadoDto } from '../api/dto/generar-credenciales-apoderado.dto.js';
import { Rol, type RolTipo } from '../../../common/constants/roles.constants.js';

/** Mensaje genérico: no revela si falló el correo o la contraseña */
const MENSAJE_CREDENCIALES = 'Credenciales incorrectas';

/** Cuenta con su persona y sus roles, tal como se lee para validar un inicio de sesión. */
const INCLUDE_CUENTA = {
  persona: true,
  cuenta_rol: { include: { rol: true } },
} satisfies Prisma.cuenta_usuarioInclude;

/** Datos para crear la cuenta de acceso de una persona. */
interface DatosCredencialesPersona {
  personaId: string;
  correoAcceso: string;
  rolNombre: RolTipo;
  nombresPersona?: string;
}

/** Cliente de la base: el de la transacción en curso o el servicio de Prisma. */
type ClienteDb = Prisma.TransactionClient | PrismaService;

/**
 * @fileoverview Servicio de aplicación para autenticación, gestión de sesiones y credenciales.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Modela la validación de contraseñas, emisión de JWT y generación
 * de cuentas temporales.
 */
@Injectable()
export class AutenticacionService {
  private readonly logger = new Logger(AutenticacionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly auditoria: AuditoriaService,
    private readonly revocacion: RevocacionTokens,
    private readonly cuentas: RepositorioCuentas,
  ) {}

  /**
   * Firma un token de sesión con un identificador propio, para poder revocarlo al cerrar sesión, y con la
   * cuenta de veces que se extendió la sesión.
   */
  emitirToken(usuario: { id: string; correo: string; roles: string[] }, extensiones = 0): string {
    const payload: JwtPayload = {
      sub: usuario.id,
      correo: usuario.correo,
      roles: usuario.roles,
      ext: extensiones,
    };
    return this.jwtService.sign(payload, { jwtid: crypto.randomUUID() });
  }

  /**
   * Extiende la sesión una sola vez: entrega un token nuevo con la misma duración y anula el anterior
   * tras unos segundos de gracia. La segunda vez hay que iniciar sesión de nuevo.
   *
   * @throws ConflictException si la sesión ya se extendió el máximo de veces o el token ya fue reemplazado
   */
  extenderSesion(usuario: UsuarioAutenticado, ip?: string | null): { access_token: string } {
    const sesion = usuario.sesion;
    if (
      !sesion ||
      sesion.extensiones >= MAX_EXTENSIONES_SESION ||
      this.revocacion.tieneRevocacion(sesion.jti)
    ) {
      throw new ConflictException('La sesión llegó a su límite. Inicie sesión de nuevo.');
    }

    this.revocacion.revocar(
      sesion.jti,
      sesion.expiraEn,
      Date.now() + GRACIA_EXTENSION_SEGUNDOS * 1000,
    );
    void this.auditoria.registrar({
      cuentaUsuarioId: usuario.id,
      ip: this.ipLimpia(ip),
      accion: 'EXTENDER_SESION',
      entidadAfectada: 'cuenta_usuario',
      entidadId: usuario.id,
      resultado: ResultadoAuditoria.EXITO,
    });
    return {
      access_token: this.emitirToken(
        { id: usuario.id, correo: usuario.correo, roles: usuario.roles },
        sesion.extensiones + 1,
      ),
    };
  }

  /** La IP sin el prefijo con el que Node representa una IPv4 dentro de una dirección IPv6. */
  private ipLimpia(ip?: string | null): string | null {
    return ip?.replace(PREFIJO_IPV4_EN_IPV6, '') || null;
  }

  /**
   * Registra un intento de inicio de sesión rechazado con su motivo. Guarda el correo escrito, nunca la
   * contraseña. El registro no se espera: no demora la respuesta ni la deshace si falla.
   */
  private auditarInicioRechazado(
    correoAcceso: string,
    ip: string | null | undefined,
    motivo: string,
    cuentaId: string | null,
  ): void {
    void this.auditoria.registrar({
      cuentaUsuarioId: cuentaId,
      ip: this.ipLimpia(ip),
      accion: 'INICIAR_SESION',
      entidadAfectada: cuentaId ? 'cuenta_usuario' : null,
      entidadId: cuentaId,
      datosDespues: { correo: correoAcceso.trim(), motivo },
      resultado: ResultadoAuditoria.RECHAZADO,
    });
  }

  /**
   * Genera una contraseña aleatoria criptográficamente segura de longitud especificada.
   * Garantiza al menos 1 letra mayúscula, 1 minúscula, 1 número y 1 símbolo.
   */
  private generateRandomPassword(length = 12): string {
    const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lowercase = 'abcdefghijklmnopqrstuvwxyz';
    const numbers = '0123456789';
    const symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?';
    const allChars = uppercase + lowercase + numbers + symbols;

    // Garantizar al menos un carácter de cada conjunto requerido
    const passwordChars: string[] = [
      uppercase[crypto.randomInt(0, uppercase.length)],
      lowercase[crypto.randomInt(0, lowercase.length)],
      numbers[crypto.randomInt(0, numbers.length)],
      symbols[crypto.randomInt(0, symbols.length)],
    ];

    // Completar el resto de caracteres de forma aleatoria segura
    for (let i = passwordChars.length; i < length; i++) {
      passwordChars.push(allChars[crypto.randomInt(0, allChars.length)]);
    }

    // Mezcla de Fisher-Yates usando crypto.randomInt para orden impredecible
    for (let i = passwordChars.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [passwordChars[i], passwordChars[j]] = [passwordChars[j], passwordChars[i]];
    }

    return passwordChars.join('');
  }

  /**
   * Valida las credenciales de una cuenta.
   * Retorna la cuenta con persona y roles, o null si las credenciales no son válidas.
   */
  async validarUsuario(
    correoAcceso: string,
    contrasena: string,
    ip?: string | null,
  ): Promise<CuentaConRelaciones | null> {
    const cuenta = await this.buscarCuentaConRelaciones(correoAcceso);

    if (!cuenta) {
      this.auditarInicioRechazado(correoAcceso, ip, 'CUENTA_INEXISTENTE', null);
      return null;
    }

    this.exigirCuentaHabilitada(cuenta, correoAcceso, ip);
    const ahora = new Date();
    this.exigirCuentaNoBloqueada(cuenta, correoAcceso, ip, ahora);

    const contrasenaValida = await bcrypt.compare(contrasena, cuenta.contrasena_hash);
    if (!contrasenaValida) {
      await this.registrarClaveIncorrecta(cuenta, correoAcceso, ip, ahora);
      return null;
    }

    return this.registrarAccesoCorrecto(cuenta.id, ahora);
  }

  /** La cuenta con su persona y sus roles, o `null` si no existe. */
  private buscarCuentaConRelaciones(correoAcceso: string): Promise<CuentaConRelaciones | null> {
    return this.prisma.cuenta_usuario.findUnique({
      where: { correo_acceso: correoAcceso.trim() },
      include: INCLUDE_CUENTA,
    });
  }

  /** Solo las cuentas activas o pendientes de su primer acceso pueden iniciar sesión. */
  private exigirCuentaHabilitada(
    cuenta: CuentaConRelaciones,
    correoAcceso: string,
    ip?: string | null,
  ): void {
    if (cuenta.estado !== estado_cuenta.ACTIVA && cuenta.estado !== estado_cuenta.PENDIENTE) {
      this.auditarInicioRechazado(correoAcceso, ip, 'CUENTA_DESHABILITADA', cuenta.id);
      throw new UnauthorizedException('La cuenta no se encuentra habilitada para iniciar sesión');
    }
  }

  /** Una cuenta bloqueada por intentos fallidos no puede iniciar sesión hasta que pase el bloqueo. */
  private exigirCuentaNoBloqueada(
    cuenta: CuentaConRelaciones,
    correoAcceso: string,
    ip: string | null | undefined,
    ahora: Date,
  ): void {
    if (cuenta.bloqueado_hasta && cuenta.bloqueado_hasta > ahora) {
      const minutosRestantes = Math.ceil(
        (cuenta.bloqueado_hasta.getTime() - ahora.getTime()) / 60000,
      );
      this.auditarInicioRechazado(correoAcceso, ip, 'CUENTA_BLOQUEADA', cuenta.id);
      throw new UnauthorizedException(
        'Cuenta bloqueada temporalmente por intentos fallidos. ' +
          `Intente nuevamente en ${minutosRestantes} minuto(s)`,
      );
    }
  }

  /** Suma el intento fallido, bloquea la cuenta si llegó al máximo y deja constancia en la bitácora. */
  private async registrarClaveIncorrecta(
    cuenta: CuentaConRelaciones,
    correoAcceso: string,
    ip: string | null | undefined,
    ahora: Date,
  ): Promise<void> {
    const bloqueada = await this.sumarIntentoFallido(cuenta, ahora);

    this.auditarInicioRechazado(correoAcceso, ip, 'CREDENCIALES_INVALIDAS', cuenta.id);
    if (bloqueada) {
      this.auditarBloqueo(cuenta.id, ip);
    }
  }

  /**
   * Guarda un intento fallido más. Si el bloqueo anterior ya venció, la cuenta vuelve a contar desde
   * cero y se limpia ese bloqueo; si el intento alcanza el máximo, bloquea la cuenta por `MINUTOS_BLOQUEO`.
   *
   * @returns `true` si este intento dejó la cuenta bloqueada
   */
  private async sumarIntentoFallido(
    cuenta: Pick<cuenta_usuario, 'id' | 'intentos_fallidos' | 'bloqueado_hasta'>,
    ahora: Date,
  ): Promise<boolean> {
    const bloqueoVencido = cuenta.bloqueado_hasta !== null && cuenta.bloqueado_hasta <= ahora;
    const intentos = (bloqueoVencido ? 0 : cuenta.intentos_fallidos) + 1;
    const bloquear = intentos >= MAX_INTENTOS_FALLIDOS;
    const bloqueadoHasta = bloqueoVencido ? null : cuenta.bloqueado_hasta;

    await this.cuentas.guardarIntentosFallidos(
      cuenta.id,
      intentos,
      bloquear ? new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60000) : bloqueadoHasta,
    );
    return bloquear;
  }

  /** Deja constancia en la bitácora de que la cuenta quedó bloqueada por intentos fallidos. */
  private auditarBloqueo(cuentaId: string, ip?: string | null): void {
    void this.auditoria.registrar({
      cuentaUsuarioId: cuentaId,
      ip: this.ipLimpia(ip),
      accion: 'BLOQUEAR_CUENTA',
      entidadAfectada: 'cuenta_usuario',
      entidadId: cuentaId,
      resultado: ResultadoAuditoria.EXITO,
    });
  }

  /** Un acceso correcto limpia los intentos fallidos y el bloqueo, y anota el último acceso. */
  private registrarAccesoCorrecto(cuentaId: string, ahora: Date): Promise<CuentaConRelaciones> {
    return this.prisma.cuenta_usuario.update({
      where: { id: cuentaId },
      data: {
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        ultimo_acceso: ahora,
      },
      include: INCLUDE_CUENTA,
    });
  }

  /**
   * Inicia sesión y emite un token JWT
   */
  async login(
    correoAcceso: string,
    contrasena: string,
    ip?: string | null,
  ): Promise<LoginResponse> {
    const cuenta = await this.validarUsuario(correoAcceso, contrasena, ip);

    if (!cuenta) {
      throw new UnauthorizedException(MENSAJE_CREDENCIALES);
    }

    const roles = rolesDe(cuenta);
    const debeCambiarPassword = cuenta.estado === estado_cuenta.PENDIENTE;

    this.auditarInicioCorrecto(cuenta.id, ip);

    return {
      access_token: this.emitirToken({ id: cuenta.id, correo: cuenta.correo_acceso, roles }),
      usuario: {
        id: cuenta.id,
        nombres: cuenta.persona.nombres,
        apellidoPaterno: cuenta.persona.apellido_paterno,
        apellidoMaterno: cuenta.persona.apellido_materno,
        correo: cuenta.correo_acceso,
        roles,
        debeCambiarPassword,
      },
      debeCambiarPassword,
    };
  }

  /** Deja constancia en la bitácora de un inicio de sesión correcto, sin esperar a que se guarde. */
  private auditarInicioCorrecto(cuentaId: string, ip?: string | null): void {
    void this.auditoria.registrar({
      cuentaUsuarioId: cuentaId,
      ip: this.ipLimpia(ip),
      accion: 'INICIAR_SESION',
      entidadAfectada: 'cuenta_usuario',
      entidadId: cuentaId,
      resultado: ResultadoAuditoria.EXITO,
    });
  }

  /**
   * Cierra la sesión de la cuenta: revoca el token con el que se hizo la petición y deja constancia en la
   * bitácora. El cliente también descarta el token.
   */
  cerrarSesion(cuentaId: string, ip?: string | null, sesion?: SesionToken): { message: string } {
    if (sesion) {
      this.revocacion.revocar(sesion.jti, sesion.expiraEn);
    }
    void this.auditoria.registrar({
      cuentaUsuarioId: cuentaId,
      ip: this.ipLimpia(ip),
      accion: 'CERRAR_SESION',
      entidadAfectada: 'cuenta_usuario',
      entidadId: cuentaId,
      resultado: ResultadoAuditoria.EXITO,
    });
    return { message: 'Sesión cerrada correctamente' };
  }

  /**
   * Permite a un usuario con credenciales temporales establecer su contraseña definitiva
   * y activa su cuenta de acceso. Solo sirve a una cuenta pendiente: una cuenta activa ya tiene contraseña
   * y debe cambiarla con `cambiarContrasena`, que exige la actual.
   *
   * @param usuarioId Identificador UUID de la cuenta de usuario
   * @param nuevaContrasena Nueva contraseña definida por el usuario
   * @returns Mensaje del resultado y un token nuevo: el anterior es de antes del cambio y ya no se acepta
   */
  async cambiarPasswordInicial(
    usuarioId: string,
    nuevaContrasena: string,
  ): Promise<CambioContrasenaResponse> {
    const cuenta = await this.cuentaParaCambiarContrasena(usuarioId);
    if (cuenta.estado !== estado_cuenta.PENDIENTE) {
      throw new BadRequestException(
        'Su cuenta ya tiene una contraseña definitiva. Use el cambio de contraseña',
      );
    }

    const esMisma = await bcrypt.compare(nuevaContrasena, cuenta.contrasena_hash);
    if (esMisma) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la contraseña temporal asignada',
      );
    }

    await this.guardarContrasena(cuenta.id, nuevaContrasena, new Date());
    return {
      mensaje: 'Contraseña actualizada exitosamente. Cuenta activada.',
      access_token: this.emitirTokenDe(cuenta),
    };
  }

  /**
   * Cambia la contraseña de quien tiene la sesión iniciada. Exige la contraseña actual: si es incorrecta
   * suma un intento fallido, igual que el inicio de sesión, y puede bloquear la cuenta.
   *
   * @returns Mensaje del resultado y un token nuevo: las demás sesiones de la cuenta quedan cerradas y esta
   * continúa con el token nuevo
   */
  async cambiarContrasena(
    usuarioId: string,
    datos: { contrasenaActual: string; nuevaContrasena: string },
    ip?: string | null,
  ): Promise<CambioContrasenaResponse> {
    const cuenta = await this.cuentaParaCambiarContrasena(usuarioId);
    if (cuenta.estado !== estado_cuenta.ACTIVA) {
      throw new BadRequestException('Debe establecer su contraseña inicial antes de cambiarla');
    }

    await this.exigirContrasenaActual(cuenta, datos.contrasenaActual, ip);
    if (await bcrypt.compare(datos.nuevaContrasena, cuenta.contrasena_hash)) {
      throw new BadRequestException('La nueva contraseña debe ser distinta de la actual');
    }

    await this.guardarContrasena(cuenta.id, datos.nuevaContrasena, new Date());
    return {
      mensaje: 'Contraseña actualizada correctamente',
      access_token: this.emitirTokenDe(cuenta),
    };
  }

  /** Verifica la contraseña actual; si no coincide, suma el intento fallido y avisa que es incorrecta. */
  private async exigirContrasenaActual(
    cuenta: CuentaConRelaciones,
    contrasenaActual: string,
    ip?: string | null,
  ): Promise<void> {
    if (await bcrypt.compare(contrasenaActual, cuenta.contrasena_hash)) {
      return;
    }
    const bloqueada = await this.sumarIntentoFallido(cuenta, new Date());
    if (bloqueada) {
      this.auditarBloqueo(cuenta.id, ip);
    }
    throw new BadRequestException('La contraseña actual es incorrecta');
  }

  /**
   * Calcula el hash de la contraseña y la guarda como definitiva: la cuenta queda activa, con el contador de
   * intentos en cero y con la hora del cambio, que cierra las sesiones emitidas antes. La contraseña se
   * guarda tal como se escribió, sin recortarla.
   */
  private async guardarContrasena(
    cuentaId: string,
    nuevaContrasena: string,
    ahora: Date,
  ): Promise<void> {
    const hash = await bcrypt.hash(nuevaContrasena, BCRYPT_ROUNDS);
    await this.cuentas.guardarContrasena(cuentaId, hash, ahora);
  }

  /** Token de sesión nuevo para la cuenta, con sus roles y sin extensiones usadas. */
  private emitirTokenDe(cuenta: CuentaConRelaciones): string {
    return this.emitirToken({
      id: cuenta.id,
      correo: cuenta.correo_acceso,
      roles: rolesDe(cuenta),
    });
  }

  /** La cuenta que va a cambiar su contraseña: debe existir y estar activa o pendiente. */
  private async cuentaParaCambiarContrasena(usuarioId: string): Promise<CuentaConRelaciones> {
    const cuenta = await this.cuentas.buscarPorId(usuarioId);

    if (!cuenta) {
      throw new NotFoundException('Cuenta no encontrada');
    }

    if (cuenta.estado !== estado_cuenta.PENDIENTE && cuenta.estado !== estado_cuenta.ACTIVA) {
      throw new UnauthorizedException(
        'La cuenta no se encuentra habilitada para cambiar contraseña',
      );
    }

    return cuenta;
  }

  /**
   * Genera credenciales temporales de acceso para una persona y le envía correo institucional
   * @param datos Objeto con los datos de la persona, correo y rol asignado
   * @param txClient Cliente transaccional opcional de Prisma
   * @returns Datos de la cuenta creada con la contraseña temporal
   */
  async generarCredencialesPersona(
    datos: DatosCredencialesPersona,
    txClient?: Prisma.TransactionClient,
  ): Promise<CredencialesPersonaResponse> {
    const db = txClient ?? this.prisma;
    const correoNormalizado = datos.correoAcceso.trim().toLowerCase();

    const persona = await this.buscarPersonaSinCuenta(db, datos.personaId);
    await this.exigirCorreoLibre(db, correoNormalizado);
    const rol = await this.buscarRol(db, datos.rolNombre);

    // Contraseña temporal aleatoria segura (12 caracteres), guardada con bcrypt
    const contrasenaTemporal = this.generateRandomPassword(12);
    const contrasenaHash = await bcrypt.hash(contrasenaTemporal, BCRYPT_ROUNDS);

    const cuentaCreada = await this.crearCuentaTemporal(txClient, {
      personaId: datos.personaId,
      correoAcceso: correoNormalizado,
      contrasenaHash,
      rolId: rol.id,
    });

    this.enviarCredencialesPorCorreo({
      destinatario: correoNormalizado,
      nombrePersona: datos.nombresPersona ?? `${persona.nombres} ${persona.apellido_paterno}`,
      contrasenaTemporal,
      rol: datos.rolNombre,
    });

    return {
      mensaje: `Credenciales generadas y enviadas exitosamente al correo ${correoNormalizado}.`,
      correoAcceso: correoNormalizado,
      cuentaUsuarioId: cuentaCreada.id,
    };
  }

  /** La persona debe existir y no tener ya una cuenta de acceso. */
  private async buscarPersonaSinCuenta(db: ClienteDb, personaId: string): Promise<persona> {
    const persona = await db.persona.findUnique({ where: { id: personaId } });
    if (!persona) {
      throw new NotFoundException('Persona no encontrada');
    }

    const cuentaExistente = await db.cuenta_usuario.findUnique({
      where: { persona_id: personaId },
    });
    if (cuentaExistente) {
      throw new ConflictException('La persona ya tiene una cuenta de acceso registrada');
    }
    return persona;
  }

  /** El correo de acceso no puede estar en uso por otra cuenta. */
  private async exigirCorreoLibre(db: ClienteDb, correoAcceso: string): Promise<void> {
    const correoExistente = await db.cuenta_usuario.findUnique({
      where: { correo_acceso: correoAcceso },
    });
    if (correoExistente) {
      throw new ConflictException('El correo de acceso ya está registrado en el sistema');
    }
  }

  /** El rol pedido debe estar configurado en la tabla de roles. */
  private async buscarRol(db: ClienteDb, nombre: RolTipo): Promise<rol> {
    const rol = await db.rol.findFirst({ where: { nombre } });
    if (!rol) {
      throw new InternalServerErrorException(`Rol '${nombre}' no configurado en el sistema`);
    }
    return rol;
  }

  /** Crea la cuenta pendiente de primer acceso y le asigna su rol; usa la transacción dada o abre una. */
  private crearCuentaTemporal(
    txClient: Prisma.TransactionClient | undefined,
    datos: { personaId: string; correoAcceso: string; contrasenaHash: string; rolId: string },
  ): Promise<cuenta_usuario> {
    const escribir = async (tx: Prisma.TransactionClient): Promise<cuenta_usuario> => {
      const cuenta = await tx.cuenta_usuario.create({
        data: {
          persona_id: datos.personaId,
          correo_acceso: datos.correoAcceso,
          contrasena_hash: datos.contrasenaHash,
          estado: estado_cuenta.PENDIENTE,
          correo_confirmado: true,
        },
      });
      await tx.cuenta_rol.create({ data: { cuenta_usuario_id: cuenta.id, rol_id: datos.rolId } });
      return cuenta;
    };
    return txClient ? escribir(txClient) : this.prisma.$transaction(escribir);
  }

  /** Envía el correo de bienvenida en segundo plano; si falla, solo queda en el registro de errores. */
  private enviarCredencialesPorCorreo(datos: {
    destinatario: string;
    nombrePersona: string;
    contrasenaTemporal: string;
    rol: RolTipo;
  }): void {
    void this.mailService
      .enviarCredencialesIniciales({ ...datos, correoAcceso: datos.destinatario })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `[AutenticacionService] Error enviando correo a '${datos.destinatario}': ${errorMsg}`,
        );
      });
  }

  /**
   * Genera credenciales de acceso para un apoderado registrado (TR-H10).
   * Crea una cuenta_usuario con estado PENDIENTE, hashea la contraseña con bcrypt (10 rounds),
   * asigna el rol Apoderado en cuenta_rol y envía correo de bienvenida.
   * Retorna la contraseña temporal en texto plano UNA SOLA VEZ.
   * @param dto Objeto de transferencia con el ID de la persona y correo de acceso
   * @returns Datos de la cuenta y contraseña temporal
   */
  async generarCredencialesApoderado(
    dto: GenerarCredencialesApoderadoDto,
  ): Promise<CredencialesApoderadoResponse> {
    const persona = await this.prisma.persona.findUnique({
      where: { id: dto.personaId },
    });
    if (!persona) {
      throw new NotFoundException('Persona no encontrada');
    }

    const apoderado = await this.prisma.apoderado.findFirst({
      where: {
        persona_id: dto.personaId,
        fecha_eliminacion: null,
      },
    });
    if (!apoderado) {
      throw new BadRequestException('La persona no está registrada como apoderado');
    }

    return this.generarCredencialesPersona({
      personaId: dto.personaId,
      correoAcceso: dto.correoAcceso,
      rolNombre: Rol.APODERADO,
      nombresPersona: `${persona.nombres} ${persona.apellido_paterno}`,
    });
  }
}

/** Nombres de los roles de la cuenta, sin los vínculos que no traen rol. */
function rolesDe(cuenta: CuentaConRelaciones): string[] {
  return cuenta.cuenta_rol
    .map((cr) => cr.rol?.nombre)
    .filter((nombre): nombre is string => Boolean(nombre));
}
