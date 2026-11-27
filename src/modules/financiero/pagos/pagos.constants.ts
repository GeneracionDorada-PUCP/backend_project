/** Moneda de los cobros en la pasarela (soles peruanos, código ISO 4217 en minúsculas). */
export const MONEDA_PAGOS = 'pen';

/** Serie de las boletas electrónicas emitidas por el colegio. */
export const SERIE_BOLETA = 'B001';

/** Dígitos del correlativo de la boleta (B001-00000001). */
export const DIGITOS_CORRELATIVO = 8;

/** Intentos para obtener un número de comprobante libre si dos pagos coinciden. */
export const INTENTOS_NUMERO_COMPROBANTE = 3;

/** URL del frontend usada en los retornos de la pasarela si no se define FRONTEND_URL. */
export const FRONTEND_URL_POR_DEFECTO = 'http://localhost:5173';

/** Medios de pago que el colegio puede registrar sin pasar por la pasarela. */
export const MEDIOS_PAGO_MANUAL = ['EFECTIVO', 'TRANSFERENCIA', 'DEPOSITO'] as const;
export type MedioPagoManual = (typeof MEDIOS_PAGO_MANUAL)[number];

/** Prefijo del código de operación de los pagos registrados por el colegio. */
export const PREFIJO_OPERACION_CAJA = 'CAJA';

/** Prefijo del código de operación cuando la matrícula queda cubierta al 100 % sin pago. */
export const PREFIJO_OPERACION_SIN_PAGO = 'BECA';
