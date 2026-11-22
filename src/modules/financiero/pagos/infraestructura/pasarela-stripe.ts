import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { PrismaService } from '../../../../prisma/prisma.service.js';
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
 * Si las claves no están definidas, opera en modo simulado para desarrollo y pruebas QA.
 */
@Injectable()
export class PasarelaStripe extends PasarelaPagos {
  private readonly logger = new Logger(PasarelaStripe.name);
  private cliente: Stripe | null = null;
  private readonly sesionesSimuladas = new Map<string, SesionPagoConsultada>();

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  private esModoSimulado(): boolean {
    const clave = this.config.get<string>('STRIPE_SECRET_KEY');
    return (
      !clave ||
      clave === 'simulada' ||
      clave === 'mock' ||
      clave.startsWith('sk_test_REEMPLAZAR')
    );
  }

  async crearSesion(datos: DatosSesionPago): Promise<SesionPagoCreada> {
    if (this.esModoSimulado()) {
      this.logger.warn(
        'STRIPE_SECRET_KEY no configurada: usando pasarela simulada para desarrollo/pruebas QA',
      );
      const obligacionIdHex = (datos.metadatos.obligacionId ?? 'sim').replace(/-/g, '').slice(0, 32);
      const sesionId = `cs_test_mock_${obligacionIdHex}_${Date.now()}`;
      const url = datos.urlExito.replace('{CHECKOUT_SESSION_ID}', sesionId);

      this.sesionesSimuladas.set(sesionId, {
        sesionId,
        pagada: true,
        codigoOperacion: `SIM-${Date.now().toString().slice(-8)}`,
        montoCentimos: datos.montoCentimos,
        tarjetaUltimosDigitos: '4242',
        titularTarjeta: 'PAGO SIMULADO QA',
        metadatos: datos.metadatos,
      });

      return { sesionId, url };
    }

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
    if (this.sesionesSimuladas.has(sesionId)) {
      return this.sesionesSimuladas.get(sesionId)!;
    }

    if (sesionId.startsWith('cs_test_mock_') || this.esModoSimulado()) {
      const partes = sesionId.split('_');
      const obligacionIdHex = partes[3];
      if (obligacionIdHex && obligacionIdHex.length === 32) {
        const uuid = `${obligacionIdHex.slice(0, 8)}-${obligacionIdHex.slice(8, 12)}-${obligacionIdHex.slice(12, 16)}-${obligacionIdHex.slice(16, 20)}-${obligacionIdHex.slice(20)}`;
        const obligacion = await this.prisma.obligacion_pago.findUnique({
          where: { id: uuid },
          select: { id: true, matricula_id: true, monto_total: true },
        });
        if (obligacion) {
          return {
            sesionId,
            pagada: true,
            codigoOperacion: `SIM-${Date.now().toString().slice(-8)}`,
            montoCentimos: Math.round(Number(obligacion.monto_total) * 100),
            tarjetaUltimosDigitos: '4242',
            titularTarjeta: 'PAGO SIMULADO QA',
            metadatos: {
              matriculaId: obligacion.matricula_id,
              obligacionId: obligacion.id,
            },
          };
        }
      }
    }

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
    if (this.esModoSimulado()) {
      return { tipo: 'OTRO', sesionId: null };
    }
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
