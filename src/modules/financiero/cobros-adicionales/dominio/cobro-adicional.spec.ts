import { describe, expect, it } from 'vitest';
import { estado_obligacion } from '@prisma/client';
import { estadoAlumnoCobro, resumirCobro, seleccionarMatriculas } from './cobro-adicional.js';

const hoy = new Date('2026-11-15');
const limite = new Date('2026-11-20');
const vencido = new Date('2026-11-10');

describe('estadoAlumnoCobro (AD-H11)', () => {
  it('un pago confirmado se muestra pagado aunque el cobro haya vencido', () => {
    expect(estadoAlumnoCobro(estado_obligacion.PAGADO, vencido, hoy)).toBe('PAGADO');
  });

  it('un cobro pendiente dentro del plazo sigue pendiente', () => {
    expect(estadoAlumnoCobro(estado_obligacion.PENDIENTE, limite, hoy)).toBe('PENDIENTE');
  });

  it('al vencer sin pago el alumno queda como no participante (sin mora)', () => {
    expect(estadoAlumnoCobro(estado_obligacion.PENDIENTE, vencido, hoy)).toBe('NO_PARTICIPANTE');
  });

  it('el último día del plazo todavía se puede pagar', () => {
    expect(estadoAlumnoCobro(estado_obligacion.PENDIENTE, hoy, hoy)).toBe('PENDIENTE');
  });
});

describe('resumirCobro', () => {
  it('cuenta pagados, pendientes y no participantes y suma lo recaudado', () => {
    const resumen = resumirCobro(
      [
        { estado: estado_obligacion.PAGADO, montoTotal: 35.5 },
        { estado: estado_obligacion.PAGADO, montoTotal: 35.5 },
        { estado: estado_obligacion.PENDIENTE, montoTotal: 35.5 },
        { estado: estado_obligacion.NO_PARTICIPANTE, montoTotal: 35.5 },
      ],
      limite,
      hoy,
    );
    expect(resumen).toEqual({
      totalAlumnos: 4,
      pagados: 2,
      pendientes: 1,
      noParticipantes: 1,
      montoRecaudado: 71,
      montoPorCobrar: 35.5,
    });
  });
});

describe('seleccionarMatriculas', () => {
  it('incluye a todos los alumnos de las secciones menos los deseleccionados', () => {
    expect(seleccionarMatriculas(['a', 'b', 'c', 'b'], ['b'])).toEqual(['a', 'c']);
  });

  it('sin exclusiones asigna el cobro a todos', () => {
    expect(seleccionarMatriculas(['a', 'b'], [])).toEqual(['a', 'b']);
  });
});
