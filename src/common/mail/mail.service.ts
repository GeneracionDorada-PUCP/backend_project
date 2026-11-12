import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import { LoggerService } from '../logger/logger.service.js';
import type { DatosCorreoCredenciales, ResultadoEnvioCorreo } from './mail.types.js';

const ASUNTO_CREDENCIALES = 'Credenciales de Acceso - Colegio de Educación Secundaria';

/** Parámetros con los que se abre la conexión SMTP. */
interface ConfiguracionSmtp {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}

/** Estilos embebidos de la plantilla de credenciales (los clientes de correo no cargan hojas externas). */
const ESTILOS_CORREO =
  '<style>' +
  'body { font-family: sans-serif; background-color: #f8fafc; padding: 20px; }' +
  '.card { max-width: 560px; margin: 0 auto; background: #ffffff; ' +
  'border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px; }' +
  '.header { border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 20px; }' +
  '.header h1 { color: #1e3a8a; font-size: 18px; margin: 0; }' +
  '.box { background: #f1f5f9; border-radius: 6px; padding: 14px; margin: 16px 0; }' +
  '.row { display: flex; justify-content: space-between; margin-bottom: 6px; }' +
  '.val { font-family: monospace; font-weight: bold; }' +
  '</style>';

/** Documento HTML hasta el título institucional de la tarjeta. */
const CABECERA_CORREO =
  '<!DOCTYPE html>' +
  '<html lang="es">' +
  '<head>' +
  '<meta charset="UTF-8">' +
  '<title>Credenciales de Acceso - Colegio de Educación Secundaria</title>' +
  ESTILOS_CORREO +
  '</head>' +
  '<body>' +
  '<div class="card">' +
  '<div class="header">' +
  '<h1>Sistema de Gestión Escolar - La Generación Dorada</h1>' +
  '</div>';

/** Despedida y cierre del documento HTML. */
const PIE_CORREO =
  '<p style="margin-top: 20px; font-size: 13px; color: #64748b;">' +
  'Atentamente,<br>' +
  '<strong>Dirección Académica y Administrativa</strong><br>' +
  'Colegio La Generación Dorada' +
  '</p>' +
  '</div>' +
  '</body>' +
  '</html>';

/**
 * @fileoverview Servicio transversal para el envío de notificaciones y correos institucionales.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Genera plantillas corporativas y despacha correos con credenciales de acceso.
 */
@Injectable()
export class MailService {
  private ultimoCorreoEnviado: DatosCorreoCredenciales | null = null;
  private transporter: Transporter | null = null;
  private transporterInicializado = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Inicializa o devuelve el transporter de nodemailer si están configuradas las variables SMTP.
   * Si no están configuradas, opera en modo sandbox seguro.
   */
  private obtenerTransporter(): Transporter | null {
    if (this.transporterInicializado) {
      return this.transporter;
    }
    this.transporterInicializado = true;

    const host = this.configService.get<string>('SMTP_HOST');
    const user = this.configService.get<string>('SMTP_USER');
    const rawPass = this.configService.get<string>('SMTP_PASS');
    const port = Number(this.configService.get<string | number>('SMTP_PORT') ?? 465);
    const secure = port === 465;

    if (!host || !user || !rawPass) {
      this.logger.log(
        '[MailService] Configuración SMTP no detectada; operando en modo sandbox/simulación.',
      );
      this.transporter = null;
      return null;
    }

    // Limpia espacios en blanco de la clave de aplicación generada por Google
    const pass = rawPass.replace(/\s+/g, '');

    this.transporter = this.crearTransporter({ host, port, secure, user: user.trim(), pass });
    return this.transporter;
  }

  /** Crea el transporter SMTP; si la librería falla, lo registra y deja el envío en modo sandbox. */
  private crearTransporter(config: ConfiguracionSmtp): Transporter | null {
    try {
      const transporter = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: { user: config.user, pass: config.pass },
      });
      this.logger.log(
        `[MailService] Transporter SMTP inicializado para host=${config.host}, user=${config.user}`,
      );
      return transporter;
    } catch (err: unknown) {
      const msj = err instanceof Error ? err.message : String(err);
      this.logger.error(`[MailService] Error al crear transporter SMTP: ${msj}`);
      return null;
    }
  }

  /**
   * Obtiene el último correo procesado en memoria (útil para pruebas unitarias)
   * @returns Datos del último correo enviado o null
   */
  obtenerUltimoCorreo(): DatosCorreoCredenciales | null {
    return this.ultimoCorreoEnviado;
  }

  /**
   * Limpia el registro de último correo enviado
   */
  limpiarUltimoCorreo(): void {
    this.ultimoCorreoEnviado = null;
  }

  /**
   * Genera la plantilla HTML institucional para credenciales de acceso temporal
   * @param datos Información de la persona y sus credenciales
   * @returns Código HTML con estilos embebidos
   */
  generarPlantillaCredenciales(datos: DatosCorreoCredenciales): string {
    return (
      CABECERA_CORREO +
      `<p>Estimado(a) <strong>${datos.nombrePersona}</strong>,</p>` +
      '<p>Le damos una cordial bienvenida a nuestra comunidad educativa. Se ha creado satisfactoriamente su cuenta institucional con el rol de ' +
      `<strong>${datos.rol}</strong>.</p>` +
      '<p>A continuación, compartimos sus credenciales de acceso al sistema:</p>' +
      '<div class="box">' +
      '<div class="row"><span>Usuario:</span> ' +
      `<span class="val">${datos.correoAcceso}</span></div>` +
      '<div class="row"><span>Contraseña temporal:</span> ' +
      `<span class="val">${datos.contrasenaTemporal}</span></div>` +
      '</div>' +
      PIE_CORREO
    );
  }

  /**
   * Envía el correo con las credenciales temporales de acceso
   * @param datos Información del usuario y sus credenciales
   * @returns Objeto con el resultado del envío
   */
  async enviarCredencialesIniciales(datos: DatosCorreoCredenciales): Promise<ResultadoEnvioCorreo> {
    this.ultimoCorreoEnviado = { ...datos };

    const transporter = this.obtenerTransporter();
    if (!transporter) {
      this.logger.log(
        `[MailService] [SANDBOX] Correo simulado para '${datos.destinatario}' ` +
          `(Rol: ${datos.rol}, Usuario: ${datos.correoAcceso})`,
      );
      return {
        exito: true,
        mensajeId: `sandbox-${Date.now()}-${datos.destinatario}`,
      };
    }

    return this.enviarPorSmtp(transporter, datos);
  }

  /** Dirección que figura como remitente: la configurada o, a falta de ella, la cuenta SMTP. */
  private remitente(): string {
    return (
      this.configService.get<string>('SMTP_FROM') ??
      `"Colegio La Generación Dorada" <${this.configService.get<string>('SMTP_USER') ?? 'no-reply@colegio.edu.pe'}>`
    );
  }

  /** Despacha el correo por SMTP; un fallo del servidor se devuelve como resultado, no se lanza. */
  private async enviarPorSmtp(
    transporter: Transporter,
    datos: DatosCorreoCredenciales,
  ): Promise<ResultadoEnvioCorreo> {
    try {
      const info = await transporter.sendMail({
        from: this.remitente(),
        to: datos.destinatario,
        subject: ASUNTO_CREDENCIALES,
        html: this.generarPlantillaCredenciales(datos),
      });

      this.logger.log(
        `[MailService] Correo enviado exitosamente a '${datos.destinatario}' ` +
          `(MessageId: ${info.messageId})`,
      );

      return { exito: true, mensajeId: info.messageId };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `[MailService] Error al enviar correo a '${datos.destinatario}': ${errorMsg}`,
      );
      return { exito: false, error: errorMsg };
    }
  }
}
