/** Número máximo de intentos fallidos antes de bloquear la cuenta */
export const MAX_INTENTOS_FALLIDOS = 5;

/** Minutos de bloqueo tras superar el máximo de intentos fallidos */
export const MINUTOS_BLOQUEO = 15;

/** Rondas de bcrypt para hashing de contraseñas */
export const BCRYPT_ROUNDS = 10;

/** Cuántas veces puede una persona extender su sesión sin volver a escribir su contraseña. */
export const MAX_EXTENSIONES_SESION = 1;

/**
 * Segundos que el token anterior sigue valiendo después de extender la sesión. La pantalla puede tener
 * peticiones en curso con el token viejo; anularlo al instante les daría 401.
 */
export const GRACIA_EXTENSION_SEGUNDOS = 30;
