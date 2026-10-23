/**
 * @description Datos para abrir una sesión de pago en la pasarela
 */
export interface DatosSesionPago {
  /** Texto que verá el apoderado en la pasarela. */
  concepto: string;
  /** Monto en céntimos de sol. */
  montoCentimos: number;
  /** Correo al que la pasarela enviará su recibo. */
  correo?: string;
  urlExito: string;
  urlCancelacion: string;
  /** Datos propios que la pasarela devuelve al confirmar el pago. */
  metadatos: Record<string, string>;
}

/**
 * @description Sesión de pago creada: el frontend redirige al apoderado a la URL
 */
export interface SesionPagoCreada {
  sesionId: string;
  url: string;
}

/**
 * @description Estado de una sesión de pago consultado en la pasarela
 */
export interface SesionPagoConsultada {
  sesionId: string;
  pagada: boolean;
  /** Identificador único de la operación en la pasarela (se guarda como código de operación). */
  codigoOperacion: string | null;
  montoCentimos: number;
  tarjetaUltimosDigitos: string | null;
  titularTarjeta: string | null;
  metadatos: Record<string, string>;
}

/**
 * @description Evento recibido de la pasarela por webhook, ya verificado
 */
export interface EventoPasarela {
  tipo: 'SESION_PAGADA' | 'OTRO';
  sesionId: string | null;
}
