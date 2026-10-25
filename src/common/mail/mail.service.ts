import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerService } from '../logger/logger.service.js';
import type { DatosCorreoCredenciales, ResultadoEnvioCorreo } from './mail.types.js';

/**
 * @fileoverview Servicio transversal para el envío de notificaciones y correos institucionales.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Genera plantillas corporativas y despacha correos con credenciales de acceso.
 */
@Injectable()
export class MailService {
  private ultimoCorreoEnviado: DatosCorreoCredenciales | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: LoggerService,
  ) {}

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
    const urlPortal =
      this.configService.get<string>('FRONTEND_URL') ?? 'http://localhost:5173';

    return (
      '<!DOCTYPE html>' +
      '<html lang="es">' +
      '<head>' +
      '<meta charset="UTF-8">' +
      '<title>Credenciales de Acceso - Colegio de Educación Secundaria</title>' +
      '<style>' +
      'body { font-family: sans-serif; background-color: #f8fafc; padding: 20px; }' +
      '.card { max-width: 560px; margin: 0 auto; background: #ffffff; ' +
      'border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px; }' +
      '.header { border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 20px; }' +
      '.header h1 { color: #1e3a8a; font-size: 18px; margin: 0; }' +
      '.box { background: #f1f5f9; border-radius: 6px; padding: 14px; margin: 16px 0; }' +
      '.row { display: flex; justify-content: space-between; margin-bottom: 6px; }' +
      '.val { font-family: monospace; font-weight: bold; }' +
      '.alert { background: #fffbeb; border-left: 4px solid #f59e0b; padding: 10px; ' +
      'font-size: 13px; color: #92400e; margin: 16px 0; }' +
      '.btn { display: inline-block; background: #1e3a8a; color: #ffffff; ' +
      'padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; }' +
      '</style>' +
      '</head>' +
      '<body>' +
      '<div class="card">' +
      '<div class="header">' +
      '<h1>Sistema de Gestión Escolar - La Generación Dorada</h1>' +
      '</div>' +
      `<p>Estimado(a) <strong>${datos.nombrePersona}</strong>,</p>` +
      '<p>Se ha creado su cuenta institucional con el rol de ' +
      `<strong>${datos.rol}</strong>.</p>` +
      '<div class="box">' +
      '<div class="row"><span>Usuario:</span> ' +
      `<span class="val">${datos.correoAcceso}</span></div>` +
      '<div class="row"><span>Contraseña temporal:</span> ' +
      `<span class="val">${datos.contrasenaTemporal}</span></div>` +
      '</div>' +
      '<div class="alert">' +
      '<strong>Importante:</strong> Esta contraseña es temporal. Al iniciar sesión por primera ' +
      'vez se le solicitará cambiarla obligatoriamente por su clave definitiva.' +
      '</div>' +
      '<div style="text-align: center; margin-top: 20px;">' +
      `<a href="${urlPortal}/login" class="btn">Ingresar al Sistema</a>` +
      '</div>' +
      '</div>' +
      '</body>' +
      '</html>'
    );
  }

  /**
   * Envía el correo con las credenciales temporales de acceso
   * @param datos Información del usuario y sus credenciales
   * @returns Objeto con el resultado del envío
   */
  async enviarCredencialesIniciales(
    datos: DatosCorreoCredenciales,
  ): Promise<ResultadoEnvioCorreo> {
    this.ultimoCorreoEnviado = { ...datos };

    this.logger.log(
      `[MailService] Correo de credenciales preparado para '${datos.destinatario}' ` +
        `(Rol: ${datos.rol}, Usuario: ${datos.correoAcceso})`,
    );

    return {
      exito: true,
      mensajeId: `mock-${Date.now()}-${datos.destinatario}`,
    };
  }
}
