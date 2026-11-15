import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import { NombreInstitucionService } from '../../modules/estructura-escolar/instituciones/aplicacion/nombre-institucion.service.js';
import { LoggerService } from '../logger/logger.service.js';
import type {
  DatosCorreoCredenciales,
  DatosCorreoRestablecimiento,
  ResultadoEnvioCorreo,
} from './mail.types.js';

/** Nombre que llevan los correos cuando no se puede leer el de la institución. */
const NOMBRE_RESPALDO = 'Colegio';

const ASUNTO_CREDENCIALES = 'Credenciales de Acceso - Colegio de Educación Secundaria';
const ASUNTO_RESTABLECIMIENTO = 'Restablecimiento de contraseña - Colegio de Educación Secundaria';

/** Estilo del botón del correo de restablecimiento (en línea: los clientes de correo no cargan hojas externas). */
const ESTILO_BOTON =
  'display: inline-block; background-color: #1e3a8a; color: #ffffff; padding: 12px 24px; ' +
  'border-radius: 6px; text-decoration: none; font-weight: bold;';

/** Reemplaza los caracteres con significado en HTML, para poner texto de terceros dentro de la plantilla. */
function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

/**
 * Documento HTML hasta el título institucional de la tarjeta; `titulo` es el de la pestaña del cliente
 * de correo y `nombre` el de la institución.
 */
function cabeceraCorreo(titulo: string, nombre: string): string {
  return (
    '<!DOCTYPE html>' +
    '<html lang="es">' +
    '<head>' +
    '<meta charset="UTF-8">' +
    `<title>${titulo}</title>` +
    ESTILOS_CORREO +
    '</head>' +
    '<body>' +
    '<div class="card">' +
    '<div class="header">' +
    `<h1>Sistema de Gestión Escolar - ${escaparHtml(nombre)}</h1>` +
    '</div>'
  );
}

/** Despedida y cierre del documento HTML, firmada con el nombre de la institución. */
function pieCorreo(nombre: string): string {
  return (
    '<p style="margin-top: 20px; font-size: 13px; color: #64748b;">' +
    'Atentamente,<br>' +
    '<strong>Dirección Académica y Administrativa</strong><br>' +
    escaparHtml(nombre) +
    '</p>' +
    '</div>' +
    '</body>' +
    '</html>'
  );
}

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
    private readonly nombreInstitucion: NombreInstitucionService,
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
   * @param nombreInstitucion Nombre de la institución para la cabecera y la firma
   * @returns Código HTML con estilos embebidos
   */
  generarPlantillaCredenciales(
    datos: DatosCorreoCredenciales,
    nombreInstitucion: string = NOMBRE_RESPALDO,
  ): string {
    return (
      cabeceraCorreo(
        'Credenciales de Acceso - Colegio de Educación Secundaria',
        nombreInstitucion,
      ) +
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
      pieCorreo(nombreInstitucion)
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

  /** Nombre de la institución para los correos; si no se puede leer, «Colegio»: el correo sale igual. */
  private async nombreDeLaInstitucion(): Promise<string> {
    try {
      return (await this.nombreInstitucion.obtener()) ?? NOMBRE_RESPALDO;
    } catch {
      return NOMBRE_RESPALDO;
    }
  }

  /** Dirección que figura como remitente: la configurada o, a falta de ella, la cuenta SMTP. */
  private remitente(nombreInstitucion: string): string {
    const nombre = nombreInstitucion.replace(/"/g, '');
    return (
      this.configService.get<string>('SMTP_FROM') ??
      `"${nombre}" <${this.configService.get<string>('SMTP_USER') ?? 'no-reply@colegio.edu.pe'}>`
    );
  }

  /**
   * Genera la plantilla HTML del correo de restablecimiento de contraseña. El nombre y el enlace se escapan.
   * @param datos Destinatario, nombre, enlace con el token y minutos de vigencia
   * @param nombreInstitucion Nombre de la institución para la cabecera y la firma
   * @returns Código HTML con estilos embebidos
   */
  generarPlantillaRestablecimiento(
    datos: DatosCorreoRestablecimiento,
    nombreInstitucion: string = NOMBRE_RESPALDO,
  ): string {
    const enlace = escaparHtml(datos.enlace);
    return (
      cabeceraCorreo(ASUNTO_RESTABLECIMIENTO, nombreInstitucion) +
      `<p>Estimado(a) <strong>${escaparHtml(datos.nombrePersona)}</strong>,</p>` +
      '<p>Recibimos una solicitud para restablecer la contraseña de su cuenta institucional. ' +
      'Use el siguiente botón para definir una nueva contraseña.</p>' +
      `<p style="text-align: center; margin: 24px 0;"><a href="${enlace}" style="${ESTILO_BOTON}">` +
      'Restablecer contraseña</a></p>' +
      '<p style="font-size: 13px; color: #64748b;">' +
      `El enlace vence en ${datos.vigenciaMinutos} minutos y solo puede usarse una vez.</p>` +
      '<div class="box">' +
      '<p style="margin: 0 0 6px 0; font-size: 12px;">Si el botón no funciona, copie este enlace en su navegador:</p>' +
      `<p style="margin: 0; font-size: 12px; word-break: break-all;"><a href="${enlace}">${enlace}</a></p>` +
      '</div>' +
      '<p style="font-size: 13px; color: #64748b;">' +
      'Si usted no solicitó este cambio, ignore este correo: su contraseña actual no se modificará.</p>' +
      pieCorreo(nombreInstitucion)
    );
  }

  /**
   * Envía el correo con el enlace de restablecimiento. El enlace lleva el token en claro: ni este método ni
   * sus registros lo escriben, ni en modo simulado.
   * @param datos Destinatario, nombre, enlace con el token y minutos de vigencia
   * @returns Objeto con el resultado del envío
   */
  async enviarRestablecimiento(datos: DatosCorreoRestablecimiento): Promise<ResultadoEnvioCorreo> {
    const transporter = this.obtenerTransporter();
    if (!transporter) {
      this.logger.log(
        `[MailService] [SANDBOX] Correo de restablecimiento simulado para '${datos.destinatario}'`,
      );
      return { exito: true, mensajeId: `sandbox-${Date.now()}-${datos.destinatario}` };
    }

    const nombreInstitucion = await this.nombreDeLaInstitucion();
    return this.despacharCorreo(transporter, {
      destinatario: datos.destinatario,
      asunto: ASUNTO_RESTABLECIMIENTO,
      html: this.generarPlantillaRestablecimiento(datos, nombreInstitucion),
      nombreInstitucion,
    });
  }

  /** Despacha el correo de credenciales por SMTP. */
  private async enviarPorSmtp(
    transporter: Transporter,
    datos: DatosCorreoCredenciales,
  ): Promise<ResultadoEnvioCorreo> {
    const nombreInstitucion = await this.nombreDeLaInstitucion();
    return this.despacharCorreo(transporter, {
      destinatario: datos.destinatario,
      asunto: ASUNTO_CREDENCIALES,
      html: this.generarPlantillaCredenciales(datos, nombreInstitucion),
      nombreInstitucion,
    });
  }

  /** Despacha un correo por SMTP; un fallo del servidor se devuelve como resultado, no se lanza. */
  private async despacharCorreo(
    transporter: Transporter,
    contenido: { destinatario: string; asunto: string; html: string; nombreInstitucion: string },
  ): Promise<ResultadoEnvioCorreo> {
    try {
      const info = await transporter.sendMail({
        from: this.remitente(contenido.nombreInstitucion),
        to: contenido.destinatario,
        subject: contenido.asunto,
        html: contenido.html,
      });

      this.logger.log(
        `[MailService] Correo enviado exitosamente a '${contenido.destinatario}' ` +
          `(MessageId: ${info.messageId})`,
      );

      return { exito: true, mensajeId: info.messageId };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `[MailService] Error al enviar correo a '${contenido.destinatario}': ${errorMsg}`,
      );
      return { exito: false, error: errorMsg };
    }
  }
}
