import { describe, expect, it } from 'vitest';
import { calcularEtapaContinuidad, EtapaContinuidad } from '../etapa-continuidad.js';

describe('calcularEtapaContinuidad', () => {
  const fechaRegistro = new Date('2026-11-01T10:00:00Z');

  it('devuelve null si el estado no es PENDIENTE', () => {
    const res = calcularEtapaContinuidad({
      estado: 'CONFIRMADA',
      fechaConformidad: null,
      cantidadObligaciones: 0,
      fechaRegistroMatricula: fechaRegistro,
      fichaFechaModificacion: null,
    });
    expect(res).toBeNull();
  });

  it('devuelve PENDIENTE_PAGO si tiene obligaciones generadas (> 0)', () => {
    const res = calcularEtapaContinuidad({
      estado: 'PENDIENTE',
      fechaConformidad: new Date('2026-11-02T10:00:00Z'),
      cantidadObligaciones: 2,
      fechaRegistroMatricula: fechaRegistro,
      fichaFechaModificacion: null,
    });
    expect(res).toBe(EtapaContinuidad.PENDIENTE_PAGO);
  });

  it('devuelve PENDIENTE_VALIDACION_DESCUENTO si fecha_conformidad no es null y tiene 0 obligaciones', () => {
    const res = calcularEtapaContinuidad({
      estado: 'PENDIENTE',
      fechaConformidad: new Date('2026-11-02T10:00:00Z'),
      cantidadObligaciones: 0,
      fechaRegistroMatricula: fechaRegistro,
      fichaFechaModificacion: null,
    });
    expect(res).toBe(EtapaContinuidad.PENDIENTE_VALIDACION_DESCUENTO);
  });

  it('devuelve PENDIENTE_VALIDACION_FICHA si fecha_conformidad es null, 0 obligaciones y ficha modificada después de fecha_registro', () => {
    const fechaModificacionPosterior = new Date('2026-11-05T12:00:00Z');
    const res = calcularEtapaContinuidad({
      estado: 'PENDIENTE',
      fechaConformidad: null,
      cantidadObligaciones: 0,
      fechaRegistroMatricula: fechaRegistro,
      fichaFechaModificacion: fechaModificacionPosterior,
    });
    expect(res).toBe(EtapaContinuidad.PENDIENTE_VALIDACION_FICHA);
  });

  it('devuelve PENDIENTE_CONFIRMACION_FICHA si fecha_conformidad es null, 0 obligaciones y ficha no modificada o modificada antes de fecha_registro', () => {
    // Caso 1: sin modificación de ficha
    const res1 = calcularEtapaContinuidad({
      estado: 'PENDIENTE',
      fechaConformidad: null,
      cantidadObligaciones: 0,
      fechaRegistroMatricula: fechaRegistro,
      fichaFechaModificacion: null,
    });
    expect(res1).toBe(EtapaContinuidad.PENDIENTE_CONFIRMACION_FICHA);

    // Caso 2: modificación de ficha anterior a la fecha de registro
    const fechaModificacionAnterior = new Date('2026-10-20T12:00:00Z');
    const res2 = calcularEtapaContinuidad({
      estado: 'PENDIENTE',
      fechaConformidad: null,
      cantidadObligaciones: 0,
      fechaRegistroMatricula: fechaRegistro,
      fichaFechaModificacion: fechaModificacionAnterior,
    });
    expect(res2).toBe(EtapaContinuidad.PENDIENTE_CONFIRMACION_FICHA);
  });
});
