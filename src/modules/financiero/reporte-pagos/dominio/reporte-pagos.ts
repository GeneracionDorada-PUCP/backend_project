import { estado_obligacion, tipo_pago } from '@prisma/client';
import {
  calcularMoraPension,
  type ConfiguracionMora,
} from '../../../matricula/portal-apoderado/dominio/reglas-pago.js';

/**
 * @description Estado de una obligación en el reporte de pagos (AD-H12). Una obligación
 * pendiente con la fecha límite vencida se reporta VENCIDA; un cobro adicional vencido sin pago
 * se reporta NO_PARTICIPANTE porque no genera deuda ni mora.
 */
export type EstadoReporte = 'PAGADO' | 'PENDIENTE' | 'VENCIDO' | 'NO_PARTICIPANTE';

/**
 * @description Datos de una obligación necesarios para el reporte
 */
export interface ObligacionReportable {
  tipoPago: tipo_pago;
  estado: estado_obligacion;
  fechaLimitePago: Date;
  montoBase: number;
  descuento: number;
  mora: number;
  montoTotal: number;
}

/**
 * @description Importes vigentes de una obligación a la fecha del reporte
 */
export interface ImportesReporte {
  estado: EstadoReporte;
  mora: number;
  montoTotal: number;
}

/**
 * @description Totales del reporte de pagos
 */
export interface TotalesReporte {
  cantidad: number;
  montoEmitido: number;
  montoRecaudado: number;
  montoPendiente: number;
  montoVencido: number;
  moraTotal: number;
  cantidadPagadas: number;
  cantidadPendientes: number;
  cantidadVencidas: number;
  cantidadNoParticipantes: number;
}

const redondear = (monto: number): number => Math.round(monto * 100) / 100;

/**
 * Estado con el que la obligación aparece en el reporte
 *
 * @param obligacion obligación de pago
 * @param hoy fecha del reporte (sin hora, UTC)
 */
export function estadoEnReporte(
  obligacion: Pick<ObligacionReportable, 'tipoPago' | 'estado' | 'fechaLimitePago'>,
  hoy: Date,
): EstadoReporte {
  if (obligacion.estado === estado_obligacion.PAGADO) {
    return 'PAGADO';
  }
  if (obligacion.estado === estado_obligacion.NO_PARTICIPANTE) {
    return 'NO_PARTICIPANTE';
  }
  const vencida =
    obligacion.estado === estado_obligacion.VENCIDO ||
    obligacion.fechaLimitePago.getTime() < hoy.getTime();
  if (!vencida) {
    return 'PENDIENTE';
  }
  return obligacion.tipoPago === tipo_pago.COBRO_ADICIONAL ? 'NO_PARTICIPANTE' : 'VENCIDO';
}

/**
 * Estado, mora e importe total vigentes. La mora de las pensiones impagas se recalcula a la
 * fecha del reporte con la configuración del año (AD-H10); el resto conserva sus importes.
 *
 * @param obligacion obligación de pago
 * @param configuracion configuración de mora del año, o null si no existe
 * @param hoy fecha del reporte
 */
export function calcularImportesReporte(
  obligacion: ObligacionReportable,
  configuracion: ConfiguracionMora | null,
  hoy: Date,
): ImportesReporte {
  const estado = estadoEnReporte(obligacion, hoy);
  if (
    obligacion.tipoPago !== tipo_pago.PENSION ||
    estado === 'PAGADO' ||
    estado === 'NO_PARTICIPANTE'
  ) {
    return { estado, mora: obligacion.mora, montoTotal: obligacion.montoTotal };
  }
  const mora = calcularMoraPension(
    {
      tipoPago: obligacion.tipoPago,
      estado: obligacion.estado,
      fechaLimitePago: obligacion.fechaLimitePago,
      montoBase: obligacion.montoBase,
      descuento: obligacion.descuento,
    },
    configuracion,
    hoy,
  );
  const neto = Math.max(0, obligacion.montoBase - obligacion.descuento);
  return { estado, mora, montoTotal: redondear(neto + mora) };
}

/**
 * Suma los importes de las obligaciones por estado
 *
 * @param importes importes vigentes de cada obligación
 */
export function totalizar(importes: ImportesReporte[]): TotalesReporte {
  const totales: TotalesReporte = {
    cantidad: importes.length,
    montoEmitido: 0,
    montoRecaudado: 0,
    montoPendiente: 0,
    montoVencido: 0,
    moraTotal: 0,
    cantidadPagadas: 0,
    cantidadPendientes: 0,
    cantidadVencidas: 0,
    cantidadNoParticipantes: 0,
  };
  for (const item of importes) {
    switch (item.estado) {
      case 'PAGADO':
        totales.cantidadPagadas += 1;
        totales.montoRecaudado += item.montoTotal;
        totales.montoEmitido += item.montoTotal;
        totales.moraTotal += item.mora;
        break;
      case 'PENDIENTE':
        totales.cantidadPendientes += 1;
        totales.montoPendiente += item.montoTotal;
        totales.montoEmitido += item.montoTotal;
        break;
      case 'VENCIDO':
        totales.cantidadVencidas += 1;
        totales.montoVencido += item.montoTotal;
        totales.montoEmitido += item.montoTotal;
        totales.moraTotal += item.mora;
        break;
      default:
        totales.cantidadNoParticipantes += 1;
    }
  }
  totales.montoEmitido = redondear(totales.montoEmitido);
  totales.montoRecaudado = redondear(totales.montoRecaudado);
  totales.montoPendiente = redondear(totales.montoPendiente);
  totales.montoVencido = redondear(totales.montoVencido);
  totales.moraTotal = redondear(totales.moraTotal);
  return totales;
}

/**
 * Situación financiera del estudiante: al día, con pagos por vencer o con deuda vencida
 *
 * @param totales totales de sus obligaciones
 */
export function situacionFinanciera(
  totales: Pick<TotalesReporte, 'cantidadVencidas' | 'cantidadPendientes'>,
): 'AL_DIA' | 'POR_PAGAR' | 'CON_DEUDA_VENCIDA' {
  if (totales.cantidadVencidas > 0) {
    return 'CON_DEUDA_VENCIDA';
  }
  return totales.cantidadPendientes > 0 ? 'POR_PAGAR' : 'AL_DIA';
}
