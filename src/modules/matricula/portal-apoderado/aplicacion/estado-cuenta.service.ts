import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import {
  estado_matricula,
  estado_obligacion,
  estado_transaccion,
  obligacion_pago,
  Prisma,
  tipo_pago,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { determinarEstadoProceso } from '../../matriculas/dominio/estado-proceso.js';
import { fechaDeHoy } from '../../matriculas/dominio/obligaciones-matricula.js';
import {
  CobroEntity,
  DetalleCobroEntity,
  EstadoCuentaEntity,
} from '../dominio/estado-cuenta.entity.js';
import {
  diasRestantes,
  evaluarCobro,
  calcularMoraPension,
  type ConfiguracionMora,
} from '../dominio/reglas-pago.js';
import { PortalApoderadoService } from './portal-apoderado.service.js';

/** Transacciones pagadas de una obligación, con su comprobante */
const PAGOS_INCLUDE = {
  pago_transaccion: {
    where: { estado_transaccion: estado_transaccion.PAGADO },
    orderBy: { fecha_hora_pago: 'desc' },
    select: { fecha_hora_pago: true, comprobante_pago: { select: { id: true } } },
  },
} as const satisfies Prisma.obligacion_pagoInclude;

type ObligacionConPagos = Prisma.obligacion_pagoGetPayload<{ include: typeof PAGOS_INCLUDE }>;

/**
 * @description Cobro listo para pagar en la pasarela
 */
export interface CobroPagable {
  obligacion: obligacion_pago;
  matriculaId: string;
  estadoMatricula: estado_matricula;
}

/**
 * Determina si una pensión ya puede mostrarse y pagarse.
 *
 * Cada cuota se habilita el día 1 de su mes.
 */
function pensionDisponible(obligacion: obligacion_pago, anio: number, hoy: Date): boolean {
  // Matrículas y actividades no tienen restricción mensual
  if (obligacion.tipo_pago !== tipo_pago.PENSION) {
    return true;
  }

  // Las pensiones pagadas siempre pueden consultarse
  if (obligacion.estado_obligacion === estado_obligacion.PAGADO) {
    return true;
  }

  const cuota = obligacion.numero_cuota;

  // Evitar habilitar pensiones sin una cuota válida
  if (cuota === null || cuota < 1 || cuota > 10) {
    return false;
  }

  // Primera cuota: marzo del año escolar
  // Date.UTC utiliza meses comenzando desde cero
  const fechaHabilitacion = new Date(Date.UTC(anio, cuota + 1, 1));

  return hoy.getTime() >= fechaHabilitacion.getTime();
}

/**
 * @description "Pagos y pensiones" del portal del apoderado: estado de cuenta de cada hijo por
 * periodo (derecho de matrícula, pensiones y actividades) y detalle de un cobro antes de pagarlo.
 * También decide si un cobro se puede pagar en línea (AD-H06 y AD-H09).
 */
@Injectable()
export class EstadoCuentaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly portal: PortalApoderadoService,
  ) {}

  /**
   * Estado de cuenta de un hijo en un periodo; por defecto, el más reciente
   *
   * @param cuentaUsuarioId cuenta del apoderado
   * @param estudianteId hijo del apoderado
   * @param anioEscolarId periodo elegido
   */
  async obtenerEstadoCuenta(
    cuentaUsuarioId: string,
    estudianteId: string,
    anioEscolarId?: string,
  ): Promise<EstadoCuentaEntity> {
    const representado = await this.portal.obtenerRepresentado(cuentaUsuarioId, estudianteId);
    const matriculas = await this.prisma.matricula.findMany({
      where: { estudiante_id: estudianteId, estado: { not: estado_matricula.ANULADA } },
      orderBy: { anio_escolar: { anio: 'desc' } },
      include: {
        anio_escolar: { select: { id: true, anio: true } },
        seccion_grado_anio: { select: { nombre: true, grado: { select: { nombre: true } } } },
        obligacion_pago: {
          orderBy: [{ fecha_limite_pago: 'asc' }, { numero_cuota: 'asc' }],
          include: PAGOS_INCLUDE,
        },
      },
    });

    const seleccionada =
      matriculas.find((m) => m.anio_escolar_id === anioEscolarId) ?? matriculas[0] ?? null;
    const hoy = fechaDeHoy();

    const configuracionMora = seleccionada
      ? await this.obtenerConfiguracionMora(seleccionada.anio_escolar_id)
      : null;

    const cobros = (seleccionada?.obligacion_pago ?? [])
      .filter((o) => {
        const pensionMesActual =
          o.tipo_pago === tipo_pago.PENSION &&
          o.fecha_limite_pago.getUTCFullYear() === hoy.getUTCFullYear() &&
          o.fecha_limite_pago.getUTCMonth() === hoy.getUTCMonth();

        // Mientras la matrícula no esté confirmada, no mostrar
        // la pensión del mes actual porque se cobrará proporcionalmente
        // en la pensión del mes siguiente.
        if (
          seleccionada!.estado !== estado_matricula.CONFIRMADA &&
          pensionMesActual &&
          o.estado_obligacion !== estado_obligacion.PAGADO
        ) {
          return false;
        }

        return pensionDisponible(
          o,
          seleccionada!.anio_escolar.anio,
          hoy,
        );
      })
      .map((o) =>
        this.aCobro(o, seleccionada!.estado, hoy, configuracionMora),
      );

    return {
      estudianteId,
      codigoEstudiante: representado.codigoEstudiante,
      nombres: representado.nombres,
      apellidoPaterno: representado.apellidoPaterno,
      apellidoMaterno: representado.apellidoMaterno,
      periodos: matriculas.map((m) => ({
        anioEscolarId: m.anio_escolar.id,
        anio: m.anio_escolar.anio,
      })),
      anioEscolarId: seleccionada?.anio_escolar.id ?? null,
      anio: seleccionada?.anio_escolar.anio ?? null,
      matriculaId: seleccionada?.id ?? null,
      estadoMatricula: seleccionada
        ? determinarEstadoProceso({
            estado: seleccionada.estado,
            fechaConformidad: seleccionada.fecha_conformidad,
            cantidadObligaciones: seleccionada.obligacion_pago.length,
          })
        : null,
      grado: seleccionada?.seccion_grado_anio?.grado.nombre ?? null,
      seccion: seleccionada?.seccion_grado_anio?.nombre ?? null,
      porcentajeDescuento: seleccionada ? Number(seleccionada.porcentaje_descuento) : 0,
      matricula: cobros.filter((c) => c.tipoPago === tipo_pago.MATRICULA),
      pensiones: cobros.filter((c) => c.tipoPago === tipo_pago.PENSION),
      actividades: cobros.filter((c) => c.tipoPago === tipo_pago.COBRO_ADICIONAL),
    };
  }

  /**
   * Detalle de un cobro de un hijo del apoderado ("Detalle del pago")
   *
   * @param cuentaUsuarioId cuenta del apoderado
   * @param obligacionId cobro
   */
  async obtenerCobro(cuentaUsuarioId: string, obligacionId: string): Promise<DetalleCobroEntity> {
    const obligacion = await this.buscarObligacionDelApoderado(cuentaUsuarioId, obligacionId);
    const matricula = obligacion.matricula;
    if (!pensionDisponible(obligacion, matricula.anio_escolar.anio, fechaDeHoy())) {
      throw new NotFoundException('Esta pensión todavía no está disponible');
    }
    const persona = matricula.estudiante.persona;
    const hoy = fechaDeHoy();
    const configuracionMora = await this.obtenerConfiguracionMora(matricula.anio_escolar_id);

    return {
      ...this.aCobro(obligacion, matricula.estado, hoy, configuracionMora),
      matriculaId: matricula.id,
      anio: matricula.anio_escolar.anio,
      estudianteId: matricula.estudiante.id,
      estudiante: [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
        .filter(Boolean)
        .join(' '),
      grado: matricula.seccion_grado_anio?.grado.nombre ?? null,
      seccion: matricula.seccion_grado_anio?.nombre ?? null,
      porcentajeDescuento: Number(matricula.porcentaje_descuento),
      fechaRegistro: obligacion.fecha_creacion,
      diasRestantes: diasRestantes(obligacion.fecha_limite_pago, hoy),
    };
  }

  /**
   * Devuelve el cobro si pertenece a un hijo del apoderado y se puede pagar en línea ahora
   *
   * @param cuentaUsuarioId cuenta del apoderado
   * @param obligacionId cobro a pagar
   * @throws UnprocessableEntityException con el motivo si no se puede pagar
   */

  async obtenerCobroPagable(cuentaUsuarioId: string, obligacionId: string): Promise<CobroPagable> {
    const hoy = fechaDeHoy();
    const obligacion = await this.buscarObligacionDelApoderado(cuentaUsuarioId, obligacionId);
    if (!pensionDisponible(obligacion, obligacion.matricula.anio_escolar.anio, hoy)) {
      throw new UnprocessableEntityException(
        'Esta pensión todavía no está habilitada para su pago',
      );
    }

    const evaluacion = evaluarCobro(
      {
        tipoPago: obligacion.tipo_pago,
        estado: obligacion.estado_obligacion,
        fechaLimitePago: obligacion.fecha_limite_pago,
      },
      obligacion.matricula.estado,
      hoy,
    );

    if (!evaluacion.pagable) {
      throw new UnprocessableEntityException(evaluacion.motivo ?? 'Este cobro no se puede pagar');
    }

    const { matricula, pago_transaccion: _pagos, ...datos } = obligacion;

    // Matrículas y actividades conservan sus importes.
    if (datos.tipo_pago !== tipo_pago.PENSION) {
      return {
        obligacion: datos,
        matriculaId: matricula.id,
        estadoMatricula: matricula.estado,
      };
    }

    // Obtener la configuración del año escolar.
    const configuracionMora = await this.obtenerConfiguracionMora(matricula.anio_escolar_id);

    if (!configuracionMora) {
      throw new UnprocessableEntityException(
        'No se encontró la configuración de pensiones del periodo',
      );
    }

    // Calcular el importe actualizado.
    const { mora, montoTotal } = this.calcularImportes(datos, configuracionMora, hoy);

    // Persistir el importe antes de crear la sesión Stripe.
    // La condición evita sobrescribir una obligación cuyo
    // estado o importe cambió durante esta operación.
    const resultado = await this.prisma.obligacion_pago.updateMany({
      where: {
        id: datos.id,
        estado_obligacion: datos.estado_obligacion,
        monto_total: datos.monto_total,
        mora_calculada: datos.mora_calculada,
      },
      data: {
        mora_calculada: new Prisma.Decimal(mora.toFixed(2)),
        monto_total: new Prisma.Decimal(montoTotal.toFixed(2)),
      },
    });

    if (resultado.count !== 1) {
      throw new UnprocessableEntityException(
        'El importe o estado del cobro cambió. Actualice la página e intente nuevamente.',
      );
    }

    const obligacionActualizada = await this.prisma.obligacion_pago.findUniqueOrThrow({
      where: { id: datos.id },
    });

    return {
      obligacion: obligacionActualizada,
      matriculaId: matricula.id,
      estadoMatricula: matricula.estado,
    };
  }

  private async buscarObligacionDelApoderado(cuentaUsuarioId: string, obligacionId: string) {
    const apoderadoId = await this.portal.obtenerApoderadoId(cuentaUsuarioId);
    const obligacion = await this.prisma.obligacion_pago.findFirst({
      where: {
        id: obligacionId,
        matricula: {
          estudiante: {
            fecha_eliminacion: null,
            estudiante_apoderado: { some: { apoderado_id: apoderadoId } },
          },
        },
      },
      include: {
        ...PAGOS_INCLUDE,
        matricula: {
          include: {
            anio_escolar: { select: { anio: true } },
            seccion_grado_anio: { select: { nombre: true, grado: { select: { nombre: true } } } },
            estudiante: {
              select: {
                id: true,
                persona: {
                  select: { nombres: true, apellido_paterno: true, apellido_materno: true },
                },
              },
            },
          },
        },
      },
    });
    if (!obligacion) {
      throw new NotFoundException('Cobro no encontrado');
    }
    return obligacion;
  }

  private aCobro(
    o: ObligacionConPagos,
    estadoMatricula: estado_matricula,
    hoy: Date,
    configuracionMora: ConfiguracionMora | null,
  ): CobroEntity {
    const evaluacion = evaluarCobro(
      {
        tipoPago: o.tipo_pago,
        estado: o.estado_obligacion,
        fechaLimitePago: o.fecha_limite_pago,
      },
      estadoMatricula,
      hoy,
    );

    const pago = o.pago_transaccion[0];

    const importes = this.calcularImportes(o, configuracionMora, hoy);

    return {
      id: o.id,
      concepto: o.concepto,
      tipoPago: o.tipo_pago,
      numeroCuota: o.numero_cuota,
      montoBase: Number(o.monto_base),
      descuento: Number(o.descuento_aplicado),
      mora: importes.mora,
      montoTotal: importes.montoTotal,
      fechaLimitePago: o.fecha_limite_pago,
      fechaPago: pago?.fecha_hora_pago ?? null,
      estado: evaluacion.estado,
      pagable: evaluacion.pagable,
      motivoNoPagable: evaluacion.pagable ? null : evaluacion.motivo,
      comprobanteId:
        o.pago_transaccion.find((p) => p.comprobante_pago)?.comprobante_pago?.id ?? null,
    };
  }

  /**
   * Obtiene la configuración de mora del año escolar.
   */
  private async obtenerConfiguracionMora(anioEscolarId: string): Promise<ConfiguracionMora | null> {
    const config = await this.prisma.configuracion_pensiones.findUnique({
      where: { anio_escolar_id: anioEscolarId },
      select: {
        aplica_mora: true,
        porcentaje_mora: true,
        dias_gracia: true,
      },
    });

    if (!config) {
      return null;
    }

    return {
      aplicaMora: config.aplica_mora,
      porcentajeMora: Number(config.porcentaje_mora),
      diasGracia: config.dias_gracia,
    };
  }

  /**
   * Calcula los importes vigentes de una obligación.
   * Solo modifica el cálculo de las pensiones impagas.
   */
  private calcularImportes(
    obligacion: obligacion_pago,
    configuracion: ConfiguracionMora | null,
    hoy: Date,
  ): { mora: number; montoTotal: number } {
    if (
      obligacion.tipo_pago !== tipo_pago.PENSION ||
      obligacion.estado_obligacion === 'PAGADO' ||
      obligacion.estado_obligacion === 'NO_PARTICIPANTE'
    ) {
      return {
        mora: Number(obligacion.mora_calculada),
        montoTotal: Number(obligacion.monto_total),
      };
    }

    const montoBase = Number(obligacion.monto_base);
    const descuento = Number(obligacion.descuento_aplicado);

    const mora = calcularMoraPension(
      {
        tipoPago: obligacion.tipo_pago,
        estado: obligacion.estado_obligacion,
        fechaLimitePago: obligacion.fecha_limite_pago,
        montoBase,
        descuento,
      },
      configuracion,
      hoy,
    );

    const montoNeto = Math.max(0, montoBase - descuento);

    return {
      mora,
      montoTotal: Math.round((montoNeto + mora) * 100) / 100,
    };
  }
}
