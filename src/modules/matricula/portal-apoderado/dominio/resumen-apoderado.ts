import { tipo_pago } from '@prisma/client';
import type { EstadoCobroVisible } from './reglas-pago.js';

/**
 * @description Cobro del estado de cuenta, reducido a lo que necesita el resumen del panel
 */
export interface CobroResumible {
  id: string;
  concepto: string;
  tipoPago: tipo_pago;
  montoTotal: number;
  fechaLimitePago: Date;
  estado: EstadoCobroVisible;
  pagable: boolean;
}

/**
 * @description Resumen financiero de un hijo en el panel principal del apoderado (AD-H07)
 */
export interface ResumenFinancieroHijo {
  cantidadPendientes: number;
  montoPendiente: number;
  cantidadVencidas: number;
  montoVencido: number;
  actividadesPendientes: number;
  proximoPago: {
    obligacionId: string;
    concepto: string;
    fechaLimitePago: Date;
    monto: number;
  } | null;
}

const redondear = (monto: number): number => Math.round(monto * 100) / 100;

/**
 * Resume el estado de cuenta de un hijo: cuánto tiene por pagar, cuánto está vencido y cuál es
 * el próximo pago que puede hacer
 *
 * @param cobros cobros visibles del estado de cuenta del periodo
 */
export function resumirCuentaHijo(cobros: CobroResumible[]): ResumenFinancieroHijo {
  const pendientes = cobros.filter((c) => c.estado === 'PENDIENTE');
  const vencidas = cobros.filter((c) => c.estado === 'VENCIDO');
  const proximo =
    [...vencidas, ...pendientes]
      .filter((c) => c.pagable)
      .sort((a, b) => a.fechaLimitePago.getTime() - b.fechaLimitePago.getTime())[0] ?? null;

  return {
    cantidadPendientes: pendientes.length,
    montoPendiente: redondear(pendientes.reduce((total, c) => total + c.montoTotal, 0)),
    cantidadVencidas: vencidas.length,
    montoVencido: redondear(vencidas.reduce((total, c) => total + c.montoTotal, 0)),
    actividadesPendientes: pendientes.filter((c) => c.tipoPago === tipo_pago.COBRO_ADICIONAL)
      .length,
    proximoPago: proximo
      ? {
          obligacionId: proximo.id,
          concepto: proximo.concepto,
          fechaLimitePago: proximo.fechaLimitePago,
          monto: proximo.montoTotal,
        }
      : null,
  };
}
