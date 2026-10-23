import { estado_matricula } from '@prisma/client';
import { determinarEstadoProceso, EstadoProcesoMatricula } from './estado-proceso.js';

describe('determinarEstadoProceso', () => {
  const base = {
    estado: estado_matricula.PENDIENTE,
    fechaConformidad: null,
    cantidadObligaciones: 0,
  };

  it('sin matrícula en el año, la familia aún no inicia', () => {
    expect(determinarEstadoProceso(null)).toBe(EstadoProcesoMatricula.SIN_INICIAR);
  });

  it('ficha enviada sin orden de pago queda pendiente de validación', () => {
    expect(determinarEstadoProceso({ ...base, fechaConformidad: new Date() })).toBe(
      EstadoProcesoMatricula.PENDIENTE_VALIDACION,
    );
  });

  it('matrícula registrada por el colegio sin ficha enviada aún no se inicia', () => {
    expect(determinarEstadoProceso(base)).toBe(EstadoProcesoMatricula.SIN_INICIAR);
  });

  it('ficha devuelta con observación (sin fecha de envío ni orden de pago) queda observada', () => {
    expect(determinarEstadoProceso({ ...base, ultimaDecisionTipo: 'OBSERVADA' })).toBe(
      EstadoProcesoMatricula.OBSERVADA,
    );
  });

  it('con la orden de pago emitida queda pendiente de pago', () => {
    expect(
      determinarEstadoProceso({ ...base, fechaConformidad: new Date(), cantidadObligaciones: 11 }),
    ).toBe(EstadoProcesoMatricula.PENDIENTE_PAGO);
  });

  it('confirmada es matriculado y anulada es anulada', () => {
    expect(determinarEstadoProceso({ ...base, estado: estado_matricula.CONFIRMADA })).toBe(
      EstadoProcesoMatricula.MATRICULADO,
    );
    expect(determinarEstadoProceso({ ...base, estado: estado_matricula.ANULADA })).toBe(
      EstadoProcesoMatricula.ANULADA,
    );
  });
});
