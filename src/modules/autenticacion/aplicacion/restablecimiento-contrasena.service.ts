import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { MailService } from '../../../common/mail/mail.service.js';
import { AuditoriaService } from '../../auditoria/aplicacion/auditoria.service.js';
import { PREFIJO_IPV4_EN_IPV6 } from '../../auditoria/auditoria.constants.js';
import { ResultadoAuditoria } from '../../auditoria/dominio/registro-auditoria.types.js';
import {
  BCRYPT_ROUNDS,
  FRONTEND_URL_POR_DEFECTO,
  LIMITE_ENLACES_POR_CUENTA,
  MINUTOS_VIGENCIA_ENLACE,
  VENTANA_LIMITE_POR_CUENTA_MINUTOS,
} from '../autenticacion.constants.js';
import {
  RepositorioCuentas,
  type CuentaParaRecuperacion,
} from '../dominio/puertos/repositorio-cuentas.js';
import { RepositorioTokensRestablecimiento } from '../dominio/puertos/repositorio-tokens-restablecimiento.js';
import { generarTokenRestablecimiento, hashearToken } from '../dominio/token-restablecimiento.js';

const ACCION_SOLICITAR = 'SOLICITAR_RESTABLECIMIENTO';
const ACCION_RESTABLECER = 'RESTABLECER_CONTRASENA';

/** Mensaje con el que se rechaza un enlace vencido, ya usado, anulado o inventado: no distingue cuál. */
const MENSAJE_ENLACE_INVALIDO = 'El enlace no es válido o ya venció';

/**
 * @description Recuperación de la contraseña desde el login (TR-H15): pide un enlace por correo, lo valida
 * sin consumirlo y lo consume una sola vez para dejar una contraseña nueva. La solicitud no revela si la
 * cuenta existe y no espera al servidor de correo. El token en claro solo vive en el enlace del correo: ni la
 * bitácora ni los registros lo escriben.
 */
@Injectable()
export class RestablecimientoContrasenaService {
  private readonly logger = new Logger(RestablecimientoContrasenaService.name);

  constructor(
    private readonly cuentas: RepositorioCuentas,
    private readonly tokens: RepositorioTokensRestablecimiento,
    private readonly mail: MailService,
    private readonly auditoria: AuditoriaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Pide el enlace para la cuenta con ese correo. Solo espera la búsqueda de la cuenta, que es la misma consulta
   * exista o no; todo lo demás (el tope por cuenta, guardar el enlace y enviar el correo) ocurre en segundo plano,
   * para que la respuesta no tarde más cuando la cuenta existe y no delate qué correos están registrados. Nunca
   * lanza un error por la cuenta.
   */
  async solicitar(correoAcceso: string, ip?: string | null): Promise<void> {
    const correo = correoAcceso.trim();
    const cuenta = await this.cuentas.buscarPorCorreo(correo);
    void this.emitirEnlace(cuenta, correo, ip).catch((error: unknown) => {
      const mensaje = error instanceof Error ? error.message : String(error);
      this.logger.warn(`No se pudo emitir el enlace de restablecimiento: ${mensaje}`);
    });
  }

  /** Indica si el enlace sirve, sin consumirlo. */
  validar(token: string): Promise<boolean> {
    return this.tokens.estaVigente(hashearToken(token), new Date());
  }

  /**
   * Consume el enlace y deja la contraseña nueva, tal como se escribió.
   *
   * @throws BadRequestException si el enlace no sirve (vencido, usado, anulado o de una cuenta deshabilitada)
   */
  async restablecer(token: string, nuevaContrasena: string, ip?: string | null): Promise<void> {
    const contrasenaHash = await bcrypt.hash(nuevaContrasena, BCRYPT_ROUNDS);
    const cuentaId = await this.tokens.restablecer(hashearToken(token), contrasenaHash, new Date());

    if (cuentaId === null) {
      this.auditarRestablecimiento(null, ip, { motivo: 'ENLACE_INVALIDO' });
      throw new BadRequestException(MENSAJE_ENLACE_INVALIDO);
    }
    this.auditarRestablecimiento(cuentaId, ip, null);
  }

  /**
   * Emite el enlace si la cuenta existe, está habilitada y no superó el tope de enlaces por cuenta; en cualquier
   * otro caso solo deja constancia del motivo en la bitácora.
   */
  private async emitirEnlace(
    cuenta: CuentaParaRecuperacion | null,
    correo: string,
    ip: string | null | undefined,
  ): Promise<void> {
    const rechazo = cuenta ? await this.motivoDeRechazo(cuenta) : 'CUENTA_INEXISTENTE';
    if (rechazo || !cuenta) {
      this.auditarSolicitud(cuenta?.id ?? null, ip, { correo, motivo: rechazo });
      return;
    }

    // El nombre del saludo se busca antes de guardar el enlace: si falla, no queda un enlace que nunca se enviará.
    const persona = await this.cuentas.buscarPersona(cuenta.personaId);
    const nombrePersona = persona
      ? `${persona.nombres} ${persona.apellidoPaterno}`
      : cuenta.correoAcceso;
    const ahora = new Date();
    const { token, hash } = generarTokenRestablecimiento();
    const expiraEn = new Date(ahora.getTime() + MINUTOS_VIGENCIA_ENLACE * 60_000);
    await this.tokens.crear(cuenta.id, hash, expiraEn, ahora);
    this.auditarSolicitud(cuenta.id, ip, null);
    this.enviarEnlace(cuenta.correoAcceso, nombrePersona, token);
  }

  /** Por qué no corresponde enviar el enlace a esta cuenta, o `null` si corresponde. */
  private async motivoDeRechazo(cuenta: CuentaParaRecuperacion): Promise<string | null> {
    if (cuenta.estado !== estado_cuenta.ACTIVA && cuenta.estado !== estado_cuenta.PENDIENTE) {
      return 'CUENTA_DESHABILITADA';
    }
    const desde = new Date(Date.now() - VENTANA_LIMITE_POR_CUENTA_MINUTOS * 60_000);
    const emitidos = await this.tokens.contarCreadosDesde(cuenta.id, desde);
    return emitidos >= LIMITE_ENLACES_POR_CUENTA ? 'LIMITE_POR_CUENTA' : null;
  }

  /**
   * Envía el correo en segundo plano: no se espera, para que la respuesta no demore más cuando la cuenta
   * existe. Un fallo queda como aviso, sin el enlace.
   */
  private enviarEnlace(correoAcceso: string, nombrePersona: string, token: string): void {
    const base = (this.config.get<string>('FRONTEND_URL') ?? FRONTEND_URL_POR_DEFECTO).replace(
      /\/+$/,
      '',
    );
    void this.mail
      .enviarRestablecimiento({
        destinatario: correoAcceso,
        nombrePersona,
        enlace: `${base}/restablecer-contrasena?token=${token}`,
        vigenciaMinutos: MINUTOS_VIGENCIA_ENLACE,
      })
      .then((resultado) => {
        if (!resultado.exito) {
          this.logger.warn(
            `No se pudo enviar el correo de restablecimiento a '${correoAcceso}': ${resultado.error}`,
          );
        }
      })
      .catch((error: unknown) => {
        const mensaje = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `Falló el envío del correo de restablecimiento a '${correoAcceso}': ${mensaje}`,
        );
      });
  }

  /** Registra la solicitud en la bitácora; el correo escrito solo se guarda cuando se rechaza, como el inicio de sesión. */
  private auditarSolicitud(
    cuentaId: string | null,
    ip: string | null | undefined,
    rechazo: { correo: string; motivo: string | null } | null,
  ): void {
    const motivo = rechazo?.motivo ?? null;
    this.registrar(ACCION_SOLICITAR, cuentaId, ip, motivo ? { ...rechazo, motivo } : null);
  }

  private auditarRestablecimiento(
    cuentaId: string | null,
    ip: string | null | undefined,
    rechazo: { motivo: string } | null,
  ): void {
    this.registrar(ACCION_RESTABLECER, cuentaId, ip, rechazo);
  }

  /** Deja el evento en la bitácora sin esperarlo. Con datos de rechazo el resultado es `RECHAZADO`. */
  private registrar(
    accion: string,
    cuentaId: string | null,
    ip: string | null | undefined,
    rechazo: Record<string, unknown> | null,
  ): void {
    void this.auditoria.registrar({
      cuentaUsuarioId: cuentaId,
      ip: ip?.replace(PREFIJO_IPV4_EN_IPV6, '') || null,
      accion,
      entidadAfectada: cuentaId ? 'cuenta_usuario' : null,
      entidadId: cuentaId,
      ...(rechazo ? { datosDespues: rechazo } : {}),
      resultado: rechazo ? ResultadoAuditoria.RECHAZADO : ResultadoAuditoria.EXITO,
    });
  }
}
