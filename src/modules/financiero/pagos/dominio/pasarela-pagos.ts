import type {
  DatosSesionPago,
  EventoPasarela,
  SesionPagoConsultada,
  SesionPagoCreada,
} from './pagos.types.js';

/**
 * @description Puerto hacia la pasarela de pagos (paquete infraestructura/pasarela_pagos del
 * diagrama de paquetes). Es una clase abstracta para usarla como token de inyección; la
 * implementación con Stripe vive en `infraestructura/` y en las pruebas se reemplaza por una
 * pasarela simulada.
 */
export abstract class PasarelaPagos {
  /**
   * Abre una sesión de pago segura alojada por la pasarela
   */
  abstract crearSesion(datos: DatosSesionPago): Promise<SesionPagoCreada>;

  /**
   * Consulta en la pasarela el estado de una sesión de pago
   */
  abstract consultarSesion(sesionId: string): Promise<SesionPagoConsultada>;

  /**
   * Verifica la firma de un webhook y devuelve el evento; lanza un error si la firma no es válida
   */
  abstract interpretarWebhook(cuerpo: Buffer, firma: string): EventoPasarela;
}
