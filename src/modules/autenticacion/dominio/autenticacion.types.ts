import type { UsuarioAutenticado } from '../../../common/types/usuario-autenticado.js';

/**
 * @description Payload firmado dentro del token JWT
 */
export interface JwtPayload {
  /** ID de la cuenta_usuario */
  sub: string;
  /** Correo de acceso de la cuenta */
  correo: string;
  /** Nombres de los roles asignados a la cuenta */
  roles: string[];
}

export type { UsuarioAutenticado };

/**
 * @description Respuesta del endpoint de login
 */
export interface LoginResponse {
  access_token: string;
  usuario: UsuarioAutenticado;
  debeCambiarPassword?: boolean;
}

/**
 * @description Credenciales de inicio de sesión
 */
export interface CredencialesLogin {
  correoAcceso: string;
  contrasena: string;
}

/**
 * @description Respuesta al generar credenciales para un apoderado (TR-H10)
 */
export interface CredencialesApoderadoResponse {
  correoAcceso: string;
  contrasenaTemporal: string;
  cuentaUsuarioId: string;
}

/**
 * @description Respuesta al generar credenciales temporales para una persona
 */
export interface CredencialesPersonaResponse {
  correoAcceso: string;
  contrasenaTemporal: string;
  cuentaUsuarioId: string;
}
