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
  /** Cuántas veces se extendió la sesión; al pasar el máximo hay que iniciar sesión de nuevo */
  ext?: number;
  /** Identificador único del token; permite revocarlo al cerrar sesión */
  jti?: string;
  /** Instante de emisión, en segundos desde 1970 (lo agrega la firma) */
  iat?: number;
  /** Instante de vencimiento, en segundos desde 1970 (lo agrega la firma) */
  exp?: number;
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
 * @description Respuesta al establecer o cambiar la contraseña: el token nuevo reemplaza al de la sesión,
 * que queda anterior al cambio y ya no se acepta
 */
export interface CambioContrasenaResponse {
  mensaje: string;
  access_token: string;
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
  mensaje: string;
  correoAcceso: string;
  cuentaUsuarioId: string;
}

/**
 * @description Respuesta al generar credenciales temporales para una persona
 */
export interface CredencialesPersonaResponse {
  mensaje: string;
  correoAcceso: string;
  cuentaUsuarioId: string;
}
