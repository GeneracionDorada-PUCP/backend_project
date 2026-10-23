import { describe, expect, it } from 'vitest';
import { aCentimos, calcularLiquidacion } from './liquidacion.js';

describe('calcularLiquidacion (AD-H04)', () => {
  it('aplica el porcentaje de descuento sobre el monto base', () => {
    expect(calcularLiquidacion(350, 10)).toEqual({
      montoBase: 350,
      porcentajeDescuento: 10,
      descuento: 35,
      montoNeto: 315,
    });
  });

  it('sin descuento el neto es igual a la base', () => {
    expect(calcularLiquidacion(450, 0).montoNeto).toBe(450);
  });

  it('con 100 % de descuento el neto es cero', () => {
    expect(calcularLiquidacion(450, 100).montoNeto).toBe(0);
  });

  it('redondea a céntimos sin errores de punto flotante', () => {
    const liquidacion = calcularLiquidacion(333.33, 12.5);
    expect(liquidacion.descuento).toBe(41.67);
    expect(liquidacion.montoNeto).toBe(291.66);
    expect(liquidacion.descuento + liquidacion.montoNeto).toBeCloseTo(333.33, 10);
  });

  it('acepta porcentajes con dos decimales', () => {
    expect(calcularLiquidacion(1000, 33.33).montoNeto).toBe(666.7);
  });

  it('rechaza porcentajes fuera de rango y montos negativos', () => {
    expect(() => calcularLiquidacion(100, -1)).toThrow(RangeError);
    expect(() => calcularLiquidacion(100, 100.01)).toThrow(RangeError);
    expect(() => calcularLiquidacion(-5, 10)).toThrow(RangeError);
  });

  it('convierte soles a céntimos enteros', () => {
    expect(aCentimos(0.1 + 0.2)).toBe(30);
    expect(aCentimos(315)).toBe(31500);
  });
});
