import { tipo_pago } from '@prisma/client';
import { calcularLiquidacion } from './liquidacion.js';

/**
 * @description Tarifas del año escolar necesarias para generar el compromiso de pago
 */
export interface TarifasMatricula {
  anio: number;
  montoMatricula: number;
  montoPension: number;
  cronograma: Array<{ numeroCuota: number; concepto: string; fechaVencimiento: Date }>;
}

/**
 * @description Obligación de pago lista para insertarse (sin matrícula ni año escolar)
 */
export interface ObligacionGenerada {
  concepto: string;
  tipoPago: tipo_pago;
  numeroCuota: number | null;
  montoBase: number;
  descuento: number;
  montoTotal: number;
  fechaLimitePago: Date;
}

/**
 * Arma el compromiso de pago de una matrícula (AD-H02 criterio 3, CF-H05 criterios 4 y 5): la
 * cuota del derecho de matrícula y una obligación por cada cuota del cronograma de pensiones,
 * todas con el porcentaje de descuento aplicado sobre el monto base institucional.
 *
 * @param tarifas tarifas vigentes del año escolar
 * @param porcentajeDescuento porcentaje de descuento registrado en la matrícula
 * @param fechaLimiteMatricula fecha límite para pagar el derecho de matrícula
 * @returns las obligaciones a registrar, empezando por la de matrícula
 */

export function generarObligacionesMatricula(
  tarifas: TarifasMatricula,
  porcentajeDescuento: number,
  fechaLimiteMatricula: Date,
  fechaConfirmacion: Date,
): ObligacionGenerada[] {
  const matricula = calcularLiquidacion(
    tarifas.montoMatricula,
    porcentajeDescuento
  );

  const pension = calcularLiquidacion(
    tarifas.montoPension,
    porcentajeDescuento
  );

  const obligaciones: ObligacionGenerada[] = [
    {
      concepto: `Derecho de matrícula ${tarifas.anio}`,
      tipoPago: tipo_pago.MATRICULA,
      numeroCuota: null,
      montoBase: matricula.montoBase,
      descuento: matricula.descuento,
      montoTotal: matricula.montoNeto,
      fechaLimitePago: fechaLimiteMatricula,
    },
  ];

  // Solo generar pensiones que no hayan vencido
  // al momento de confirmar la matrícula.

  const fechaReferencia = new Date(
    fechaConfirmacion.toISOString().slice(0, 10)
  );

  const cuotas = [...tarifas.cronograma]
    .filter(cuota => {
      const vencimiento = new Date(
        cuota.fechaVencimiento.toISOString().slice(0, 10)
      );

      return vencimiento.getTime() >= fechaReferencia.getTime();
    })
    .sort((a, b) => a.numeroCuota - b.numeroCuota);

  for (const cuota of cuotas) {
    obligaciones.push({
      concepto: cuota.concepto,
      tipoPago: tipo_pago.PENSION,
      numeroCuota: cuota.numeroCuota,
      montoBase: pension.montoBase,
      descuento: pension.descuento,
      montoTotal: pension.montoNeto,
      fechaLimitePago: cuota.fechaVencimiento,
    });
  }

  return obligaciones;
}

/**
 * Fecha límite del derecho de matrícula: el inicio de clases si aún no llega; si el año ya
 * empezó, se da un plazo de días desde hoy.
 *
 * @param inicioAnioEscolar fecha de inicio del año escolar
 * @param hoy fecha actual (sin hora)
 * @param diasPlazo días de plazo cuando el año ya empezó
 */
export function calcularFechaLimiteMatricula(
  inicioAnioEscolar: Date,
  hoy: Date,
  diasPlazo: number,
): Date {
  if (inicioAnioEscolar.getTime() > hoy.getTime()) {
    return inicioAnioEscolar;
  }
  const limite = new Date(hoy);
  limite.setUTCDate(limite.getUTCDate() + diasPlazo);
  return limite;
}

/**
 * Fecha actual sin hora, en UTC, que es como Prisma representa las columnas `date`.
 */
export function fechaDeHoy(): Date {
  return new Date(new Date().toISOString().slice(0, 10));
}

/**
 * Calcula el monto proporcional por los días restantes
 * del mes en que se paga la matrícula.
 *
 * No incluye el día del pago.
 * Utiliza los días reales del mes.
 */
export function calcularProporcionalPrimeraPension(
  montoPension: number,
  fechaPago: Date,
): number {
  const anio = fechaPago.getUTCFullYear();
  const mes = fechaPago.getUTCMonth();
  const diaPago = fechaPago.getUTCDate();

  const diasDelMes = new Date(
    Date.UTC(anio, mes + 1, 0),
  ).getUTCDate();

  const diasRestantes = diasDelMes - diaPago;

  const adicional =
    (montoPension * diasRestantes) / diasDelMes;

  return Math.round((adicional + Number.EPSILON) * 100) / 100;
}
