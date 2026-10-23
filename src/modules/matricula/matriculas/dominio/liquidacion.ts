/**
 * @description Cálculo del monto neto de un cobro a partir de su monto base y del porcentaje de
 * descuento registrado en la matrícula (AD-H04). Se trabaja en céntimos enteros para no arrastrar
 * errores de redondeo de los números de punto flotante en montos de dinero.
 */
export interface Liquidacion {
  /** Monto base según la tarifa institucional vigente del año escolar. */
  montoBase: number;
  /** Porcentaje de descuento aplicado (0 a 100). */
  porcentajeDescuento: number;
  /** Monto descontado, redondeado a céntimos. */
  descuento: number;
  /** Monto a pagar: base menos descuento. */
  montoNeto: number;
}

/**
 * Convierte un monto en soles a céntimos enteros.
 *
 * @param monto monto en soles, con hasta dos decimales
 * @returns monto en céntimos
 */
export function aCentimos(monto: number): number {
  return Math.round(monto * 100);
}

/**
 * Calcula la liquidación de un cobro aplicando el porcentaje de descuento.
 *
 * @param montoBase monto base en soles
 * @param porcentajeDescuento porcentaje de descuento entre 0 y 100
 * @returns la liquidación con el descuento y el monto neto
 */
export function calcularLiquidacion(montoBase: number, porcentajeDescuento: number): Liquidacion {
  if (montoBase < 0) {
    throw new RangeError('El monto base no puede ser negativo');
  }
  if (porcentajeDescuento < 0 || porcentajeDescuento > 100) {
    throw new RangeError('El porcentaje de descuento debe estar entre 0 y 100');
  }

  const baseCentimos = aCentimos(montoBase);
  const descuentoCentimos = Math.round((baseCentimos * porcentajeDescuento) / 100);

  return {
    montoBase: baseCentimos / 100,
    porcentajeDescuento,
    descuento: descuentoCentimos / 100,
    montoNeto: (baseCentimos - descuentoCentimos) / 100,
  };
}
