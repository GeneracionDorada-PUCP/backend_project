import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { MONEDA_PAGOS } from '../pagos.constants.js';
import { PasarelaPagos } from '../dominio/pasarela-pagos.js';
import type {
  DatosSesionPago,
  EventoPasarela,
  SesionPagoConsultada,
  SesionPagoCreada,
} from '../dominio/pagos.types.js';

/**
 * @description Implementación de la pasarela de pagos con Stripe Checkout. El apoderado paga en
 * una página alojada por Stripe, de modo que los datos de la tarjeta nunca pasan por el
 * servidor del colegio. Las claves se leen de STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET.
 */
@Injectable()
export class PasarelaStripe extends PasarelaPagos {
  private readonly logger = new Logger(PasarelaStripe.name);
  private cliente: Stripe | null = null;

  constructor(private readonly config: ConfigService) {
    super();
  }

  async crearSesion(datos: DatosSesionPago): Promise<SesionPagoCreada> {
    const sesion = await this.obtenerCliente().checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: MONEDA_PAGOS,
            unit_amount: datos.montoCentimos,
            product_data: { name: datos.concepto },
          },
        },
      ],
      customer_email: datos.correo,
      client_reference_id: datos.metadatos.matriculaId,
      metadata: datos.metadatos,
      payment_intent_data: {
        metadata: datos.metadatos,
        receipt_email: datos.correo,
        description: datos.concepto,
      },
      success_url: datos.urlExito,
      cancel_url: datos.urlCancelacion,
    });

    if (!sesion.url) {
      throw new ServiceUnavailableException('La pasarela de pagos no devolvió la URL de pago');
    }
    return { sesionId: sesion.id, url: sesion.url };
  }

  async consultarSesion(sesionId: string): Promise<SesionPagoConsultada> {
    const sesion = await this.obtenerCliente().checkout.sessions.retrieve(sesionId, {
      expand: ['payment_intent.latest_charge'],
    });

    const intento = typeof sesion.payment_intent === 'object' ? sesion.payment_intent : null;
    const cargo =
      intento && typeof intento.latest_charge === 'object' ? intento.latest_charge : null;
    const tarjeta = cargo?.payment_method_details?.card ?? null;
    const codigoOperacion =
      typeof sesion.payment_intent === 'string' ? sesion.payment_intent : (intento?.id ?? null);

    return {
      sesionId: sesion.id,
      pagada: sesion.payment_status === 'paid',
      codigoOperacion,
      montoCentimos: sesion.amount_total ?? 0,
      tarjetaUltimosDigitos: tarjeta?.last4 ?? null,
      titularTarjeta: cargo?.billing_details?.name ?? null,
      metadatos: { ...sesion.metadata },
    };
  }

  interpretarWebhook(cuerpo: Buffer, firma: string): EventoPasarela {
    const secreto = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!secreto) {
      throw new ServiceUnavailableException('El webhook de la pasarela no está configurado');
    }
    const evento = this.obtenerCliente().webhooks.constructEvent(cuerpo, firma, secreto);

    switch (evento.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        return { tipo: 'SESION_PAGADA', sesionId: evento.data.object.id };
      default:
        return { tipo: 'OTRO', sesionId: null };
    }
  }

  /**
   * Crea el cliente de Stripe la primera vez que se usa, para que el backend arranque aunque
   * la clave no esté configurada en los entornos donde no se prueba el pago
   */
  private obtenerCliente(): Stripe {
    if (this.cliente) {
      return this.cliente;
    }
    const clave = this.config.get<string>('STRIPE_SECRET_KEY');
    if (!clave) {
      this.logger.warn('STRIPE_SECRET_KEY no está definida');
      throw new ServiceUnavailableException('La pasarela de pagos no está configurada');
    }
    this.cliente = new Stripe(clave);
    return this.cliente;
  }
}
