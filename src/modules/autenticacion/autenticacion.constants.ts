/** Número máximo de intentos fallidos antes de bloquear la cuenta */
export const MAX_INTENTOS_FALLIDOS = 5;

/** Minutos de bloqueo tras superar el máximo de intentos fallidos */
export const MINUTOS_BLOQUEO = 15;

/** Mensaje que ve una persona cuya cuenta fue bloqueada por la administración. */
export const MENSAJE_CUENTA_BLOQUEADA =
  'Su cuenta está bloqueada. Comuníquese con la administración.';

/** Código con el que el cliente distingue una cuenta bloqueada por la administración de otras razones de un 401. */
export const CODIGO_CUENTA_BLOQUEADA = 'CUENTA_BLOQUEADA';

/** Rondas de bcrypt para hashing de contraseñas */
export const BCRYPT_ROUNDS = 10;

/** Cuántas veces puede una persona extender su sesión sin volver a escribir su contraseña. */
export const MAX_EXTENSIONES_SESION = 1;

/**
 * Segundos que el token anterior sigue valiendo después de extender la sesión. La pantalla puede tener
 * peticiones en curso con el token viejo; anularlo al instante les daría 401.
 */
export const GRACIA_EXTENSION_SEGUNDOS = 30;

/** Minutos que vale el enlace de restablecimiento de contraseña desde que se emite. */
export const MINUTOS_VIGENCIA_ENLACE = 10;

/** Máximo de enlaces de restablecimiento que se emiten para una misma cuenta dentro de la ventana. */
export const LIMITE_ENLACES_POR_CUENTA = 3;

/** Minutos de la ventana en la que se cuentan los enlaces emitidos para una cuenta. */
export const VENTANA_LIMITE_POR_CUENTA_MINUTOS = 60;

/** Dirección del frontend para armar el enlace del correo cuando no se define FRONTEND_URL (desarrollo local). */
export const FRONTEND_URL_POR_DEFECTO = 'http://localhost:5173';

/** Ventana, en milisegundos, en la que se cuentan las peticiones por IP de los endpoints públicos de restablecimiento. */
export const VENTANA_LIMITE_POR_IP_MS = 15 * 60 * 1000;

/** Peticiones por IP permitidas en la ventana para pedir el enlace de restablecimiento. */
export const LIMITE_SOLICITUDES_POR_IP = 5;

/** Peticiones por IP permitidas en la ventana para validar el enlace y para restablecer la contraseña. */
export const LIMITE_RESTABLECIMIENTOS_POR_IP = 10;

/** Respuesta a toda solicitud de enlace, exista o no la cuenta: no revela qué correos están registrados. */
export const MENSAJE_SOLICITUD_ENLACE =
  'Si el correo está registrado, le enviamos un enlace para restablecer su contraseña.';

/** Mensaje con el que se responde (429) al superar el límite de peticiones por IP. */
export const MENSAJE_DEMASIADAS_SOLICITUDES =
  'Demasiadas solicitudes. Intente nuevamente en unos minutos.';
