/**
 * @fileoverview Tipos e interfaces para el servicio de envío de correos institucionales.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Modela las estructuras de datos para notificación de credenciales temporales.
 */

export interface DatosCorreoCredenciales {
  destinatario: string;
  nombrePersona: string;
  correoAcceso: string;
  contrasenaTemporal: string;
  rol: string;
}

/** Datos del correo con el enlace para restablecer la contraseña (TR-H15). */
export interface DatosCorreoRestablecimiento {
  destinatario: string;
  nombrePersona: string;
  /** Enlace completo, con el token en claro; no debe escribirse en ningún registro. */
  enlace: string;
  vigenciaMinutos: number;
}

export interface ResultadoEnvioCorreo {
  exito: boolean;
  mensajeId?: string;
  error?: string;
}
