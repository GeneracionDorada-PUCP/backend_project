import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  estado_matricula,
  estado_obligacion,
  estado_transaccion,
  Prisma,
  tipo_comprobante,
  tipo_pago,
} from '@prisma/client';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { aCentimos, calcularLiquidacion } from '../../../matricula/matriculas/dominio/liquidacion.js';
import { EstadoCuentaService } from '../../../matricula/portal-apoderado/aplicacion/estado-cuenta.service.js';
import { PortalApoderadoService } from '../../../matricula/portal-apoderado/aplicacion/portal-apoderado.service.js';
import { ComprobantePagoEntity } from '../dominio/comprobante-pago.entity.js';
import { ConfirmacionPagoEntity } from '../dominio/confirmacion-pago.entity.js';
import type { EventoPasarela, SesionPagoConsultada } from '../dominio/pagos.types.js';
import { PasarelaPagos } from '../dominio/pasarela-pagos.js';
import { SesionPagoEntity } from '../dominio/sesion-pago.entity.js';
import {
  DIGITOS_CORRELATIVO,
  FRONTEND_URL_POR_DEFECTO,
  INTENTOS_NUMERO_COMPROBANTE,
  PREFIJO_OPERACION_CAJA,
  PREFIJO_OPERACION_SIN_PAGO,
  type MedioPagoManual,
  SERIE_BOLETA,
} from '../pagos.constants.js';
import {
  calcularProporcionalPrimeraPension,
} from '../../../matricula/matriculas/dominio/obligaciones-matricula.js';

/** Datos del comprobante que se cargan para armar ComprobantePagoEntity */
const COMPROBANTE_INCLUDE = {
  pago_transaccion: {
    include: {
      obligacion_pago: {
        include: {
          matricula: {
            include: {
              estudiante: { include: { persona: true } },
              seccion_grado_anio: { include: { grado: true } },
              anio_escolar: { include: { institucion: true } },
            },
          },
        },
      },
    },
  },
} as const satisfies Prisma.comprobante_pagoInclude;

type ComprobanteConRelaciones = Prisma.comprobante_pagoGetPayload<{
  include: typeof COMPROBANTE_INCLUDE;
}>;

/** Datos de un pago ya realizado, venga de la pasarela o de la caja del colegio. */
interface DatosPagoRegistrado {
  codigoOperacion: string;
  obligacionId: string;
  montoCentimos: number;
  /** Sesión de la pasarela o medio de pago en caja. */
  referencia: string;
  tarjetaUltimosDigitos: string | null;
  titular: string | null;
}

/**
 * @description Pago en línea mediante la pasarela de pagos: el derecho de matrícula (AD-H06) y,
 * con el estudiante matriculado, sus pensiones y actividades (AD-H09). Abre la sesión de pago,
 * confirma la transacción, emite el comprobante digital y, si es el derecho de matrícula, deja la
 * matrícula en estado CONFIRMADA ("Matriculado / Pagado").
 */
@Injectable()
export class PagosService {
  private readonly logger = new Logger(PagosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pasarela: PasarelaPagos,
    private readonly portalApoderado: PortalApoderadoService,
    private readonly estadoCuenta: EstadoCuentaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Abre la sesión de pago de un cobro de un hijo del apoderado: el derecho de matrícula una vez
   * aprobada la ficha (AD-H06) o, con el estudiante matriculado, una pensión o actividad (AD-H09).
   *
   * @param usuario apoderado autenticado
   * @param obligacionId cobro a pagar
   * @returns la URL de la pasarela a la que se redirige al apoderado
   */
  async iniciarPago(usuario: UsuarioAutenticado, obligacionId: string): Promise<SesionPagoEntity> {
    const { obligacion, matriculaId } = await this.estadoCuenta.obtenerCobroPagable(
      usuario.id,
      obligacionId,
    );
    const monto = Number(obligacion.monto_total);

    const matriculaEstudiante = await this.prisma.matricula.findUniqueOrThrow({
      where: { id: matriculaId },
      select: {
        estudiante: {
          select: {
            persona: {
              select: {
                nombres: true,
                apellido_paterno: true,
                apellido_materno: true,
              },
            },
          },
        },
      },
    });

    const personaEstudiante = matriculaEstudiante.estudiante.persona;

    const nombreEstudiante = [
      personaEstudiante.nombres,
      personaEstudiante.apellido_paterno,
      personaEstudiante.apellido_materno,
    ]
      .filter(Boolean)
      .join(' ');

    // Con 100 % de descuento no hay nada que cobrar: el cobro queda cubierto sin pasar por la
    // pasarela y, si es el derecho de matrícula, el estudiante queda matriculado
    if (aCentimos(monto) === 0) {
      await this.prisma.$transaction(async (tx) => {
        await tx.obligacion_pago.update({
          where: { id: obligacion.id },
          data: { estado_obligacion: estado_obligacion.PAGADO },
        });
        if (obligacion.tipo_pago === tipo_pago.MATRICULA) {
          await tx.matricula.update({
            where: { id: matriculaId },
            data: { estado: estado_matricula.CONFIRMADA },
          });
        }
      });
      this.logger.log(
        `Cobro ${obligacion.id} cubierto sin pago (${PREFIJO_OPERACION_SIN_PAGO} 100 %)`,
      );
      return { sesionId: null, url: null, monto: 0, confirmadaSinPago: true };
    }

    const frontendUrl = (
      this.config.get<string>('FRONTEND_URL') ?? FRONTEND_URL_POR_DEFECTO
    ).replace(/\/+$/, '');
    const sesion = await this.pasarela.crearSesion({
      concepto: `${obligacion.concepto} - ${nombreEstudiante}`.slice(0, 120),
      montoCentimos: aCentimos(monto),
      correo: usuario.correo,
      urlExito: `${frontendUrl}/apoderado/pagos/resultado?session_id={CHECKOUT_SESSION_ID}`,
      urlCancelacion: `${frontendUrl}/apoderado/pagos/cobros/${obligacion.id}?cancelado=1`,
      metadatos: {
        matriculaId,
        obligacionId: obligacion.id,
        cuentaUsuarioId: usuario.id,
      },
    });

    this.logger.log(`Sesión de pago ${sesion.sesionId} creada para el cobro ${obligacion.id}`);
    return { sesionId: sesion.sesionId, url: sesion.url, monto, confirmadaSinPago: false };
  }

  /**
   * Confirma el pago al volver de la pasarela. Consulta el estado real en la pasarela (no confía
   * en lo que envía el navegador) y, si está pagado, registra la transacción y el comprobante.
   *
   * @param usuario apoderado autenticado
   * @param sesionId id de la sesión de pago
   */
  async confirmarPago(
    usuario: UsuarioAutenticado,
    sesionId: string,
  ): Promise<ConfirmacionPagoEntity> {
    const sesion = await this.pasarela.consultarSesion(sesionId);
    const matriculaId = sesion.metadatos.matriculaId;
    if (!matriculaId) {
      throw new BadRequestException('La sesión de pago no corresponde a una matrícula');
    }
    // Verifica que la matrícula sea de un representado del apoderado que consulta
    await this.portalApoderado.obtenerMatriculaDelApoderado(usuario.id, matriculaId);

    const obligacionId = sesion.metadatos.obligacionId ?? null;
    if (!sesion.pagada) {
      return { pagado: false, matriculaId, obligacionId, comprobante: null };
    }
    const comprobante = await this.registrarPago(sesion);
    return { pagado: true, matriculaId, obligacionId, comprobante };
  }

  /**
   * Procesa un webhook de la pasarela. Es la vía principal de confirmación: funciona aunque el
   * apoderado cierre el navegador antes de volver al sistema.
   *
   * @param cuerpo cuerpo crudo de la petición, necesario para verificar la firma
   * @param firma cabecera de firma enviada por la pasarela
   */
  async procesarWebhook(cuerpo: Buffer | undefined, firma: string | undefined): Promise<void> {
    if (!cuerpo || !firma) {
      throw new BadRequestException('Webhook sin cuerpo o sin firma');
    }
    let evento: EventoPasarela;
    try {
      evento = this.pasarela.interpretarWebhook(cuerpo, firma);
    } catch (error: unknown) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      this.logger.warn('Webhook rechazado: firma inválida');
      throw new BadRequestException('Firma del webhook inválida');
    }

    if (evento.tipo !== 'SESION_PAGADA' || !evento.sesionId) {
      return;
    }
    const sesion = await this.pasarela.consultarSesion(evento.sesionId);
    if (sesion.pagada) {
      await this.registrarPago(sesion);
    }
  }

  /**
   * Devuelve un comprobante. El apoderado solo ve los de sus representados; el Director y el
   * Administrador ven cualquiera.
   *
   * @param usuario usuario autenticado
   * @param comprobanteId id del comprobante
   */
  async obtenerComprobante(
    usuario: UsuarioAutenticado,
    comprobanteId: string,
  ): Promise<ComprobantePagoEntity> {
    const comprobante = await this.prisma.comprobante_pago.findUnique({
      where: { id: comprobanteId },
      include: COMPROBANTE_INCLUDE,
    });
    if (!comprobante) {
      throw new NotFoundException('Comprobante no encontrado');
    }

    const esPersonal = usuario.roles.some(
      (rol) => rol === Rol.DIRECTOR || rol === Rol.ADMINISTRADOR,
    );
    if (!esPersonal) {
      const matriculaId = comprobante.pago_transaccion.obligacion_pago.matricula_id;
      try {
        await this.portalApoderado.obtenerMatriculaDelApoderado(usuario.id, matriculaId);
      } catch {
        throw new NotFoundException('Comprobante no encontrado');
      }
    }
    return this.aComprobante(comprobante);
  }

  /**
   * Registra la transacción pagada, emite el comprobante y confirma la matrícula en una sola
   * transacción. Es idempotente: si la operación ya se registró (por el webhook o por la
   * confirmación del navegador), devuelve el comprobante existente.
   */
  private async registrarPago(sesion: SesionPagoConsultada): Promise<ComprobantePagoEntity> {
    const obligacionId = sesion.metadatos.obligacionId;
    if (!obligacionId) {
      throw new BadRequestException('La sesión de pago no indica la obligación pagada');
    }
    return this.registrarTransaccion({
      codigoOperacion: sesion.codigoOperacion ?? sesion.sesionId,
      obligacionId,
      montoCentimos: sesion.montoCentimos,
      referencia: sesion.sesionId,
      tarjetaUltimosDigitos: sesion.tarjetaUltimosDigitos,
      titular: sesion.titularTarjeta,
    });
  }

  /**
   * Registra un pago hecho en el colegio (efectivo, transferencia o depósito): emite el mismo
   * comprobante que el pago en línea y, si es el derecho de matrícula, confirma la matrícula.
   * Aplica las mismas reglas de cobro que el pago en línea (por ejemplo, la mora vigente).
   *
   * @param obligacionId cobro pagado
   * @param medioPago medio con el que pagó la familia
   * @param numeroOperacion número de operación del banco, si lo hay
   */
  async registrarPagoManual(
    obligacionId: string,
    medioPago: MedioPagoManual,
    numeroOperacion?: string,
  ): Promise<ComprobantePagoEntity> {
    const { obligacion } = await this.estadoCuenta.obtenerCobroPagableEnCaja(obligacionId);
    const operacion = numeroOperacion?.trim();
    const comprobante = await this.registrarTransaccion({
      codigoOperacion: `${PREFIJO_OPERACION_CAJA}-${randomUUID()}`,
      obligacionId: obligacion.id,
      montoCentimos: aCentimos(Number(obligacion.monto_total)),
      referencia: operacion ? `${medioPago} ${operacion}` : medioPago,
      tarjetaUltimosDigitos: null,
      titular: null,
    });
    this.logger.log(`Pago en caja (${medioPago}) registrado para el cobro ${obligacion.id}`);
    return comprobante;
  }

  /**
   * Registra la transacción pagada, emite el comprobante y confirma la matrícula en una sola
   * transacción. Es idempotente por código de operación.
   */
  private async registrarTransaccion(pago: DatosPagoRegistrado): Promise<ComprobantePagoEntity> {
    const { codigoOperacion, obligacionId } = pago;

    for (let intento = 1; intento <= INTENTOS_NUMERO_COMPROBANTE; intento++) {
      try {
        const comprobanteId = await this.prisma.$transaction(async (tx) => {
          const existente = await tx.pago_transaccion.findUnique({
            where: { codigo_operacion: codigoOperacion },
            select: { comprobante_pago: { select: { id: true } } },
          });
          if (existente?.comprobante_pago) {
            return existente.comprobante_pago.id;
          }

          const obligacion = await tx.obligacion_pago.findUnique({
            where: { id: obligacionId },
            include: {
              matricula: {
                select: {
                  estudiante: {
                    select: {
                      estudiante_apoderado: {
                        where: { es_principal: true },
                        select: {
                          apoderado: {
                            select: {
                              persona: {
                                select: { cuenta_usuario: { select: { correo_acceso: true } } },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          });
          if (!obligacion) {
            throw new NotFoundException('La obligación pagada no existe');
          }

          const montoPagado = pago.montoCentimos / 100;
          const transaccion = await tx.pago_transaccion.create({
            data: {
              obligacion_pago_id: obligacion.id,
              codigo_operacion: codigoOperacion,
              pasarela_transaccion_id: pago.referencia.slice(0, 100),
              tarjeta_ultimos_digitos: pago.tarjetaUltimosDigitos,
              nombre_titular_tarjeta: pago.titular?.slice(0, 150) ?? null,
              monto_pagado: montoPagado,
              estado_transaccion: estado_transaccion.PAGADO,
            },
          });

          const cubreDeuda = pago.montoCentimos >= aCentimos(Number(obligacion.monto_total));
          if (cubreDeuda) {
            await tx.obligacion_pago.update({
              where: { id: obligacion.id },
              data: { estado_obligacion: estado_obligacion.PAGADO },
            });
            if (obligacion.tipo_pago === tipo_pago.MATRICULA) {
              await this.ajustarPrimeraPension(
                tx,
                obligacion.matricula_id,
              );

              await tx.matricula.update({
                where: { id: obligacion.matricula_id },
                data: { estado: estado_matricula.CONFIRMADA },
              });
            }
          } else {
            this.logger.error(
              `Pago ${codigoOperacion} menor al monto de la obligación ${obligacion.id}; ` +
                'la obligación sigue pendiente',
            );
          }

          const correo =
            obligacion.matricula.estudiante.estudiante_apoderado[0]?.apoderado.persona
              .cuenta_usuario?.correo_acceso ?? null;
          const comprobante = await tx.comprobante_pago.create({
            data: {
              pago_transaccion_id: transaccion.id,
              numero_comprobante: await this.siguienteNumeroComprobante(tx),
              tipo_comprobante: tipo_comprobante.BOLETA_ELECTRONICA,
              correo_notificado: correo,
            },
          });
          return comprobante.id;
        });

        this.logger.log(`Pago ${codigoOperacion} registrado; comprobante ${comprobanteId}`);
        const comprobante = await this.prisma.comprobante_pago.findUniqueOrThrow({
          where: { id: comprobanteId },
          include: COMPROBANTE_INCLUDE,
        });
        return this.aComprobante(comprobante);
      } catch (error: unknown) {
        // Dos registros simultáneos: el número de comprobante o la operación ya se usaron
        const duplicado =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!duplicado || intento === INTENTOS_NUMERO_COMPROBANTE) {
          throw error;
        }
      }
    }
    throw new ConflictException('No se pudo registrar el pago; intente nuevamente');
  }

  private async siguienteNumeroComprobante(tx: Prisma.TransactionClient): Promise<string> {
    const ultimo = await tx.comprobante_pago.findFirst({
      where: { numero_comprobante: { startsWith: `${SERIE_BOLETA}-` } },
      orderBy: { numero_comprobante: 'desc' },
      select: { numero_comprobante: true },
    });
    const correlativo = ultimo ? Number(ultimo.numero_comprobante.split('-')[1]) + 1 : 1;
    return `${SERIE_BOLETA}-${String(correlativo).padStart(DIGITOS_CORRELATIVO, '0')}`;
  }

  private async ajustarPrimeraPension(
    tx: Prisma.TransactionClient,
    matriculaId: string,
  ): Promise<void> {
    const matricula = await tx.matricula.findUniqueOrThrow({
      where: { id: matriculaId },
      select: {
        estado: true,
        porcentaje_descuento: true,
        anio_escolar: {
          select: { anio: true },
        },
      },
    });

    // Evitar aplicar el proporcional nuevamente.
    if (matricula.estado === estado_matricula.CONFIRMADA) {
      return;
    }

    // Obtener la fecha actual en Perú.
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const obtener = (tipo: string) =>
      Number(partes.find((parte) => parte.type === tipo)?.value);

    const fechaPago = new Date(Date.UTC(
      obtener('year'),
      obtener('month') - 1,
      obtener('day'),
    ));

    // No aplicar proporcional a matrículas anticipadas.
    if (
      fechaPago.getUTCFullYear() !== matricula.anio_escolar.anio
    ) {
      return;
    }

    const inicioMesActual = new Date(Date.UTC(
      fechaPago.getUTCFullYear(),
      fechaPago.getUTCMonth(),
      1,
    ));

    const inicioMesSiguiente = new Date(Date.UTC(
      fechaPago.getUTCFullYear(),
      fechaPago.getUTCMonth() + 1,
      1,
    ));

    const inicioMesPosterior = new Date(Date.UTC(
      fechaPago.getUTCFullYear(),
      fechaPago.getUTCMonth() + 2,
      1,
    ));

    // Comprobar si existe una pensión del mes actual.
    const pensionActual = await tx.obligacion_pago.findFirst({
      where: {
        matricula_id: matriculaId,
        tipo_pago: tipo_pago.PENSION,
        fecha_limite_pago: {
          gte: inicioMesActual,
          lt: inicioMesSiguiente,
        },
      },
    });

    // No duplicar el cobro del mes actual.
    // Este caso requiere resolver primero esa obligación.
    if (pensionActual) {
      const transaccionesActuales = await tx.pago_transaccion.count({
        where: {
          obligacion_pago_id: pensionActual.id,
        },
      });

      if (
        pensionActual.estado_obligacion === estado_obligacion.PAGADO ||
        transaccionesActuales > 0
      ) {
        this.logger.warn(
          `No se ajustó la primera pensión de ${matriculaId}: la pensión del mes actual tiene pagos registrados`,
        );
        return;
      }
    }

    const primeraPension = await tx.obligacion_pago.findFirst({
      where: {
        matricula_id: matriculaId,
        tipo_pago: tipo_pago.PENSION,
        fecha_limite_pago: {
          gte: inicioMesSiguiente,
          lt: inicioMesPosterior,
        },
      },
    });

    if (!primeraPension) {
      this.logger.warn(
        `No existe una pensión del mes siguiente para la matrícula ${matriculaId}`,
      );
      return;
    }

    if (primeraPension.estado_obligacion === estado_obligacion.PAGADO) {
      throw new ConflictException(
        'No se puede ajustar una pensión que ya está pagada',
      );
    }

    // No modificar obligaciones con transacciones existentes.
    const transacciones = await tx.pago_transaccion.count({
      where: {
        obligacion_pago_id: primeraPension.id,
      },
    });

    if (transacciones > 0) {
      return;
    }

    const montoPension = Number(primeraPension.monto_base);

    const proporcional = calcularProporcionalPrimeraPension(
      montoPension,
      fechaPago,
    );

    const liquidacion = calcularLiquidacion(
      montoPension + proporcional,
      Number(matricula.porcentaje_descuento),
    );

    await tx.obligacion_pago.update({
      where: { id: primeraPension.id },
      data: {
        monto_base: liquidacion.montoBase,
        descuento_aplicado: liquidacion.descuento,
        monto_total: liquidacion.montoNeto,
      },
    });

    if (pensionActual) {
      await tx.obligacion_pago.delete({
        where: { id: pensionActual.id },
      });
    }
  }

  private aComprobante(c: ComprobanteConRelaciones): ComprobantePagoEntity {
    const transaccion = c.pago_transaccion;
    const obligacion = transaccion.obligacion_pago;
    const matricula = obligacion.matricula;
    const persona = matricula.estudiante.persona;
    const institucion = matricula.anio_escolar.institucion;

    return {
      id: c.id,
      numeroComprobante: c.numero_comprobante,
      tipoComprobante: c.tipo_comprobante,
      fechaEmision: c.fecha_emision,
      correoNotificado: c.correo_notificado,
      obligacionId: obligacion.id,
      tipoPago: obligacion.tipo_pago,
      concepto: obligacion.concepto,
      porcentajeDescuento: Number(matricula.porcentaje_descuento),
      montoBase: Number(obligacion.monto_base),
      descuento: Number(obligacion.descuento_aplicado),
      montoPagado: Number(transaccion.monto_pagado),
      codigoOperacion: transaccion.codigo_operacion,
      fechaPago: transaccion.fecha_hora_pago,
      tarjetaUltimosDigitos: transaccion.tarjeta_ultimos_digitos,
      titularTarjeta: transaccion.nombre_titular_tarjeta,
      matriculaId: matricula.id,
      estadoMatricula: matricula.estado,
      anio: matricula.anio_escolar.anio,
      estudiante: [persona.apellido_paterno, persona.apellido_materno]
        .filter(Boolean)
        .join(' ')
        .concat(`, ${persona.nombres}`),
      codigoEstudiante: matricula.estudiante.codigo_estudiante,
      grado: matricula.seccion_grado_anio?.grado.nombre ?? null,
      seccion: matricula.seccion_grado_anio?.nombre ?? null,
      institucion: institucion.nombre,
      codigoModular: institucion.codigo_modular,
      direccionInstitucion: institucion.direccion,
    };
  }
}
