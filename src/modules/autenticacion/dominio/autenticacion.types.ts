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

/**
 * @description Datos públicos del usuario autenticado (sin campos sensibles)
 */
export interface UsuarioAutenticado {
  id: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  correo: string;
  roles: string[];
}

/**
 * @description Respuesta del endpoint de login
 */
export interface LoginResponse {
  access_token: string;
  usuario: UsuarioAutenticado;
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

/** Número máximo de intentos fallidos antes de bloquear la cuenta */
export const MAX_INTENTOS_FALLIDOS = 5;

/** Minutos de bloqueo tras superar el máximo de intentos fallidos */
export const MINUTOS_BLOQUEO = 15;

/** Rondas de bcrypt para hashing de contraseñas */
export const BCRYPT_ROUNDS = 10;
