/** Longitud máxima del nombre del cobro adicional (columna cobro_extracurricular.nombre). */
export const LONGITUD_MAXIMA_NOMBRE_COBRO = 100;

/** Longitud mínima del nombre para que el apoderado entienda qué está pagando. */
export const LONGITUD_MINIMA_NOMBRE_COBRO = 3;

/** Longitud máxima de la descripción del cobro adicional. */
export const LONGITUD_MAXIMA_DESCRIPCION_COBRO = 500;

/** Monto máximo de un cobro adicional (numeric(10,2)). */
export const MONTO_MAXIMO_COBRO = 99_999_999.99;

/** Tiempo máximo de la transacción que publica el cobro (crea una obligación por alumno). */
export const OPCIONES_TRANSACCION_COBRO = { timeout: 30000, maxWait: 10000 };
