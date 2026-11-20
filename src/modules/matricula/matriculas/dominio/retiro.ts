import { estado_obligacion, tipo_pago } from '@prisma/client';

/**
 * @description Datos mínimos de una obligación de pago para decidir qué ocurre con ella cuando
 * el estudiante se retira del colegio
 */
export interface ObligacionRetiro {
  id: string;
  tipoPago: tipo_pago;
  estado: estado_obligacion;
  fechaLimitePago: Date;
  montoTotal: number;
}

/** Tipos de cobro que dejan de generarse para un estudiante retirado. */
const TIPOS_CONGELABLES: tipo_pago[] = [tipo_pago.PENSION, tipo_pago.COBRO_ADICIONAL];

/**
 * Obligaciones que se congelan al retirar al estudiante (AD-H14): pensiones y actividades aún
 * pendientes cuyo vencimiento es posterior a la fecha de retiro. Las anteriores siguen como
 * deuda a liquidar.
 *
 * @param obligaciones obligaciones de la matrícula
 * @param fechaRetiro fecha efectiva del retiro (sin hora, UTC)
 * @returns ids de las obligaciones que pasan a NO_PARTICIPANTE
 */
export function obligacionesACongelar(
  obligaciones: ObligacionRetiro[],
  fechaRetiro: Date,
): string[] {
  return obligaciones
    .filter(
      (o) =>
        TIPOS_CONGELABLES.includes(o.tipoPago) &&
        o.estado === estado_obligacion.PENDIENTE &&
        o.fechaLimitePago.getTime() > fechaRetiro.getTime(),
    )
    .map((o) => o.id);
}

/**
 * Obligaciones que vuelven a cobrarse si se revierte el retiro: las que se congelaron por
 * vencer después de la fecha de retiro.
 *
 * @param obligaciones obligaciones de la matrícula
 * @param fechaRetiro fecha de retiro registrada
 * @returns ids de las obligaciones que vuelven a PENDIENTE
 */
export function obligacionesARestaurar(
  obligaciones: ObligacionRetiro[],
  fechaRetiro: Date,
): string[] {
  return obligaciones
    .filter(
      (o) =>
        TIPOS_CONGELABLES.includes(o.tipoPago) &&
        o.estado === estado_obligacion.NO_PARTICIPANTE &&
        o.fechaLimitePago.getTime() > fechaRetiro.getTime(),
    )
    .map((o) => o.id);
}

/**
 * Deuda que el estudiante retirado aún debe liquidar: cobros pendientes o vencidos que no se
 * congelaron.
 *
 * @param obligaciones obligaciones de la matrícula
 * @param congeladas ids de las obligaciones congeladas por el retiro
 * @returns monto total adeudado, redondeado a céntimos
 */
export function calcularDeudaPendiente(
  obligaciones: ObligacionRetiro[],
  congeladas: string[],
): number {
  const total = obligaciones
    .filter(
      (o) =>
        !congeladas.includes(o.id) &&
        (o.estado === estado_obligacion.PENDIENTE || o.estado === estado_obligacion.VENCIDO),
    )
    .reduce((suma, o) => suma + o.montoTotal, 0);
  return Math.round(total * 100) / 100;
}
