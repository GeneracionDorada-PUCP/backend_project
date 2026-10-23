import { describe, expect, it } from 'vitest';
import {
  calcularFechaLimiteMatricula,
  generarObligacionesMatricula,
  TarifasMatricula,
} from './obligaciones-matricula.js';

const TARIFAS: TarifasMatricula = {
  anio: 2027,
  montoMatricula: 350,
  montoPension: 450,
  cronograma: [
    { numeroCuota: 2, concepto: 'Pensión de abril 2027', fechaVencimiento: new Date('2027-04-28') },
    { numeroCuota: 1, concepto: 'Pensión de marzo 2027', fechaVencimiento: new Date('2027-03-28') },
  ],
};

describe('generarObligacionesMatricula (AD-H02, CF-H05)', () => {
  it('genera la cuota de matrícula y una pensión por cuota del cronograma', () => {
    const obligaciones = generarObligacionesMatricula(TARIFAS, 10, new Date('2027-03-01'));

    expect(obligaciones).toHaveLength(3);
    expect(obligaciones[0]).toMatchObject({
      concepto: 'Derecho de matrícula 2027',
      tipoPago: 'MATRICULA',
      numeroCuota: null,
      montoBase: 350,
      descuento: 35,
      montoTotal: 315,
    });
    expect(obligaciones.slice(1).map((o) => o.numeroCuota)).toEqual([1, 2]);
    expect(obligaciones[1]).toMatchObject({ tipoPago: 'PENSION', montoBase: 450, montoTotal: 405 });
  });

  it('sin cronograma solo genera la cuota de matrícula', () => {
    const obligaciones = generarObligacionesMatricula(
      { ...TARIFAS, cronograma: [] },
      0,
      new Date('2027-03-01'),
    );
    expect(obligaciones).toHaveLength(1);
    expect(obligaciones[0].montoTotal).toBe(350);
  });
});

describe('calcularFechaLimiteMatricula', () => {
  it('usa el inicio de clases si aún no llega', () => {
    const limite = calcularFechaLimiteMatricula(new Date('2027-03-01'), new Date('2026-10-11'), 7);
    expect(limite.toISOString().slice(0, 10)).toBe('2027-03-01');
  });

  it('da días de plazo si el año ya empezó', () => {
    const limite = calcularFechaLimiteMatricula(new Date('2026-03-02'), new Date('2026-10-11'), 7);
    expect(limite.toISOString().slice(0, 10)).toBe('2026-10-18');
  });
});
