import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { MailService } from '../../../common/mail/mail.service.js';
import { AuditoriaService } from '../../auditoria/aplicacion/auditoria.service.js';
import { PREFIJO_IPV4_EN_IPV6 } from '../../auditoria/auditoria.constants.js';
import { GRACIA_EXTENSION_SEGUNDOS, MAX_EXTENSIONES_SESION } from '../autenticacion.constants.js';
import { ResultadoAuditoria } from '../../auditoria/dominio/registro-auditoria.types.js';
import { RevocacionTokens } from './revocacion-tokens.js';
import type { SesionToken } from '../../../common/types/usuario-autenticado.js';
import { PrismaCuentaUsuarioWithRelations } from '../dominio/entities/cuenta-usuario.entity.js';
import {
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

type CuentaConRelaciones = PrismaCuentaUsuarioWithRelations & {
  persona: NonNullable<PrismaCuentaUsuarioWithRelations['persona']>;
  cuenta_rol: NonNullable<PrismaCuentaUsuarioWithRelations['cuenta_rol']>;
};

/**
 * @fileoverview Servicio de aplicación para autenticación, gestión de sesiones y credenciales.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Modela la validación de contraseñas, emisión de JWT y generación
 * de cuentas temporales.
 */
@Injectable()
export class AutenticacionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly auditoria: AuditoriaService,
    private readonly revocacion: RevocacionTokens,
  ) {}

  /**
   * Firma un token de sesión con un identificador propio, para poder revocarlo al cerrar sesión, y con la
   * cuenta de veces que se extendió la sesión.
   */
  emitirToken(
    usuario: { id: string; correo: string; roles: string[] },
    extensiones = 0,
  ): string {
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

    this.revocacion.revocar(sesion.jti, sesion.expiraEn, Date.now() + GRACIA_EXTENSION_SEGUNDOS * 1000);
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
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { correo_acceso: correoAcceso.trim() },
      include: {
        persona: true,
        cuenta_rol: { include: { rol: true } },
      },
    });

    if (!cuenta) {
      this.auditarInicioRechazado(correoAcceso, ip, 'CUENTA_INEXISTENTE', null);
      return null;
    }

    if (
      cuenta.estado !== estado_cuenta.ACTIVA &&
      cuenta.estado !== estado_cuenta.PENDIENTE
    ) {
      this.auditarInicioRechazado(correoAcceso, ip, 'CUENTA_DESHABILITADA', cuenta.id);
      throw new UnauthorizedException(
        'La cuenta no se encuentra habilitada para iniciar sesión',
      );
    }

    const ahora = new Date();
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

    const contrasenaValida = await bcrypt.compare(
      contrasena,
      cuenta.contrasena_hash,
    );

    if (!contrasenaValida) {
      const intentos = cuenta.intentos_fallidos + 1;
      const bloquear = intentos >= MAX_INTENTOS_FALLIDOS;

      await this.prisma.cuenta_usuario.update({
        where: { id: cuenta.id },
        data: {
          intentos_fallidos: intentos,
          bloqueado_hasta: bloquear
            ? new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60000)
            : cuenta.bloqueado_hasta,
        },
      });

      this.auditarInicioRechazado(correoAcceso, ip, 'CREDENCIALES_INVALIDAS', cuenta.id);
      if (bloquear) {
        void this.auditoria.registrar({
          cuentaUsuarioId: cuenta.id,
          ip: this.ipLimpia(ip),
          accion: 'BLOQUEAR_CUENTA',
          entidadAfectada: 'cuenta_usuario',
          entidadId: cuenta.id,
          resultado: ResultadoAuditoria.EXITO,
        });
      }

      return null;
    }

    const actualizada = await this.prisma.cuenta_usuario.update({
      where: { id: cuenta.id },
      data: {
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        ultimo_acceso: ahora,
      },
      include: {
        persona: true,
        cuenta_rol: { include: { rol: true } },
      },
    });

    return actualizada;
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

    const roles = cuenta.cuenta_rol
      .map((cr) => cr.rol?.nombre)
      .filter((nombre): nombre is string => Boolean(nombre));

    const payload: JwtPayload = {
      sub: cuenta.id,
      correo: cuenta.correo_acceso,
      roles,
    };

    const debeCambiarPassword = cuenta.estado === estado_cuenta.PENDIENTE;

    void this.auditoria.registrar({
      cuentaUsuarioId: cuenta.id,
      ip: this.ipLimpia(ip),
      accion: 'INICIAR_SESION',
      entidadAfectada: 'cuenta_usuario',
      entidadId: cuenta.id,
      resultado: ResultadoAuditoria.EXITO,
    });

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

  /**
   * Cierra la sesión de la cuenta: revoca el token con el que se hizo la petición y deja constancia en la
   * bitácora. El cliente también descarta el token.
   */
  cerrarSesion(
    cuentaId: string,
    ip?: string | null,
    sesion?: SesionToken,
  ): { message: string } {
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
   * Obtiene los datos del usuario autenticado por su ID de cuenta
   */
  async me(usuarioId: string): Promise<UsuarioAutenticado> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: usuarioId },
      include: {
        persona: true,
        cuenta_rol: {
          include: {
            rol: true,
          },
        },
      },
    });

    if (!cuenta) {
      throw new UnauthorizedException('Cuenta no encontrada');
    }

    if (
      cuenta.estado !== estado_cuenta.ACTIVA &&
      cuenta.estado !== estado_cuenta.PENDIENTE
    ) {
      throw new UnauthorizedException(
        'La cuenta no se encuentra habilitada para acceder',
      );
    }

    const ahora = new Date();
    if (cuenta.bloqueado_hasta && cuenta.bloqueado_hasta > ahora) {
      throw new UnauthorizedException(
        'La cuenta se encuentra temporalmente bloqueada',
      );
    }

    if (!cuenta.persona) {
      throw new UnauthorizedException(
        'La cuenta no tiene una persona asociada',
      );
    }

    const roles = cuenta.cuenta_rol
      .map((cr) => cr.rol?.nombre)
      .filter((nombre): nombre is string => Boolean(nombre));

    return {
      id: cuenta.id,
      nombres: cuenta.persona.nombres,
      apellidoPaterno: cuenta.persona.apellido_paterno,
      apellidoMaterno: cuenta.persona.apellido_materno,
      correo: cuenta.correo_acceso,
      roles,
      debeCambiarPassword: cuenta.estado === estado_cuenta.PENDIENTE,
    };
  }

  /**
   * Permite a un usuario con credenciales temporales establecer su contraseña definitiva
   * y activa su cuenta de acceso.
   * @param usuarioId Identificador UUID de la cuenta de usuario
   * @param nuevaContrasena Nueva contraseña definida por el usuario
   * @returns Objeto con mensaje descriptivo del resultado
   */
  async cambiarPasswordInicial(
    usuarioId: string,
    nuevaContrasena: string,
  ): Promise<{ mensaje: string }> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: usuarioId },
    });

    if (!cuenta) {
      throw new NotFoundException('Cuenta no encontrada');
    }

    if (
      cuenta.estado !== estado_cuenta.PENDIENTE &&
      cuenta.estado !== estado_cuenta.ACTIVA
    ) {
      throw new UnauthorizedException(
        'La cuenta no se encuentra habilitada para cambiar contraseña',
      );
    }

    const esMisma = await bcrypt.compare(
      nuevaContrasena,
      cuenta.contrasena_hash,
    );
    if (esMisma) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la contraseña temporal asignada',
      );
    }

    const nuevoHash = await bcrypt.hash(nuevaContrasena, BCRYPT_ROUNDS);

    await this.prisma.cuenta_usuario.update({
      where: { id: usuarioId },
      data: {
        contrasena_hash: nuevoHash,
        estado: estado_cuenta.ACTIVA,
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        fecha_modificacion: new Date(),
      },
    });

    return {
      mensaje: 'Contraseña actualizada exitosamente. Cuenta activada.',
    };
  }

  /**
   * Genera credenciales temporales de acceso para una persona y le envía correo institucional
   * @param datos Objeto con los datos de la persona, correo y rol asignado
   * @param txClient Cliente transaccional opcional de Prisma
   * @returns Datos de la cuenta creada con la contraseña temporal
   */
  async generarCredencialesPersona(
    datos: {
      personaId: string;
      correoAcceso: string;
      rolNombre: RolTipo;
      nombresPersona?: string;
    },
    txClient?: Prisma.TransactionClient,
  ): Promise<CredencialesPersonaResponse> {
    const db = txClient ?? this.prisma;
    const correoNormalizado = datos.correoAcceso.trim().toLowerCase();

    // 1. Validar que la persona exista
    const persona = await db.persona.findUnique({
      where: { id: datos.personaId },
    });
    if (!persona) {
      throw new NotFoundException('Persona no encontrada');
    }

    // 2. Verificar que no exista ya una cuenta_usuario para esa persona
    const cuentaExistente = await db.cuenta_usuario.findUnique({
      where: { persona_id: datos.personaId },
    });
    if (cuentaExistente) {
      throw new ConflictException(
        'La persona ya tiene una cuenta de acceso registrada',
      );
    }

    // 3. Verificar que el correoAcceso no esté en uso
    const correoExistente = await db.cuenta_usuario.findUnique({
      where: { correo_acceso: correoNormalizado },
    });
    if (correoExistente) {
      throw new ConflictException(
        'El correo de acceso ya está registrado en el sistema',
      );
    }

    // 4. Buscar el rol solicitado en la tabla rol
    const rol = await db.rol.findFirst({
      where: { nombre: datos.rolNombre },
    });
    if (!rol) {
      throw new InternalServerErrorException(
        `Rol '${datos.rolNombre}' no configurado en el sistema`,
      );
    }

    // 5. Generar contraseña temporal aleatoria segura (12 caracteres)
    const contrasenaTemporal = this.generateRandomPassword(12);

    // 6. Hashear contraseña con bcrypt (10 rounds)
    const contrasenaHash = await bcrypt.hash(contrasenaTemporal, BCRYPT_ROUNDS);

    // 7. Operación en BD (usa txClient si existe o abre una transacción)
    const ejecutarEscritura = async (tx: Prisma.TransactionClient) => {
      const cuenta = await tx.cuenta_usuario.create({
        data: {
          persona_id: datos.personaId,
          correo_acceso: correoNormalizado,
          contrasena_hash: contrasenaHash,
          estado: estado_cuenta.PENDIENTE,
          correo_confirmado: true,
        },
      });

      await tx.cuenta_rol.create({
        data: {
          cuenta_usuario_id: cuenta.id,
          rol_id: rol.id,
        },
      });

      return cuenta;
    };

    const cuentaCreada = txClient
      ? await ejecutarEscritura(txClient)
      : await this.prisma.$transaction(ejecutarEscritura);

    // 8. Enviar correo de bienvenida con credenciales de acceso inicial
    const nombreCompleto =
      datos.nombresPersona ??
      `${persona.nombres} ${persona.apellido_paterno}`;

    await this.mailService.enviarCredencialesIniciales({
      destinatario: correoNormalizado,
      nombrePersona: nombreCompleto,
      correoAcceso: correoNormalizado,
      contrasenaTemporal,
      rol: datos.rolNombre,
    });

    return {
      correoAcceso: correoNormalizado,
      contrasenaTemporal,
      cuentaUsuarioId: cuentaCreada.id,
    };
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
      throw new BadRequestException(
        'La persona no está registrada como apoderado',
      );
    }

    return this.generarCredencialesPersona({
      personaId: dto.personaId,
      correoAcceso: dto.correoAcceso,
      rolNombre: Rol.APODERADO,
      nombresPersona: `${persona.nombres} ${persona.apellido_paterno}`,
    });
  }
}
