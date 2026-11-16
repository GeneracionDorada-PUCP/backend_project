import { describe, expect, it } from 'vitest';
import { estado_obligacion, tipo_pago } from '@prisma/client';
import {
  calcularDeudaPendiente,
  obligacionesACongelar,
  obligacionesARestaurar,
  type ObligacionRetiro,
} from './retiro.js';

const fechaRetiro = new Date('2026-08-15');

const obligacion = (
  id: string,
  tipoPago: tipo_pago,
  fecha: string,
  estado: estado_obligacion = estado_obligacion.PENDIENTE,
  montoTotal = 100,
): ObligacionRetiro => ({ id, tipoPago, estado, fechaLimitePago: new Date(fecha), montoTotal });

describe('retiro de estudiante', () => {
  const obligaciones = [
    obligacion('matricula', tipo_pago.MATRICULA, '2026-03-01', estado_obligacion.PAGADO),
    obligacion('julio', tipo_pago.PENSION, '2026-07-28', estado_obligacion.VENCIDO, 420),
    obligacion('agosto', tipo_pago.PENSION, '2026-08-28', estado_obligacion.PENDIENTE, 420),
    obligacion('setiembre', tipo_pago.PENSION, '2026-09-28', estado_obligacion.PENDIENTE, 420),
    obligacion('paseo', tipo_pago.COBRO_ADICIONAL, '2026-10-01', estado_obligacion.PENDIENTE, 80),
    obligacion('pagada', tipo_pago.PENSION, '2026-10-28', estado_obligacion.PAGADO, 420),
  ];

  it('congela las pensiones y actividades pendientes posteriores al retiro', () => {
    expect(obligacionesACongelar(obligaciones, fechaRetiro)).toEqual([
      'agosto',
      'setiembre',
      'paseo',
    ]);
  });

  it('no congela cobros pagados ni la deuda anterior al retiro', () => {
    const congeladas = obligacionesACongelar(obligaciones, fechaRetiro);
    expect(congeladas).not.toContain('julio');
    expect(congeladas).not.toContain('pagada');
    expect(congeladas).not.toContain('matricula');
  });

  it('la deuda a liquidar solo incluye lo pendiente que no se congeló', () => {
    const congeladas = obligacionesACongelar(obligaciones, fechaRetiro);
    expect(calcularDeudaPendiente(obligaciones, congeladas)).toBe(420);
  });

  it('al revertir el retiro restaura solo lo congelado por el retiro', () => {
    const tras = obligaciones.map((o) =>
      ['agosto', 'setiembre', 'paseo'].includes(o.id)
        ? { ...o, estado: estado_obligacion.NO_PARTICIPANTE }
        : o,
    );
    expect(obligacionesARestaurar(tras, fechaRetiro)).toEqual(['agosto', 'setiembre', 'paseo']);
  });
});
