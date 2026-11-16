import { describe, expect, it } from 'vitest';
import { tipo_resultado_promocion } from '@prisma/client';
import { evaluarResultadoPromocion } from './continuidad.js';

describe('evaluarResultadoPromocion (AD-H01 + AC-H27)', () => {
  it('PROMOVIDO pasa al grado siguiente sin bloqueo', () => {
    expect(evaluarResultadoPromocion(tipo_resultado_promocion.PROMOVIDO)).toEqual({
      repite: false,
      bloqueo: null,
    });
  });

  it('PERMANECE se matricula en el mismo grado', () => {
    expect(evaluarResultadoPromocion(tipo_resultado_promocion.PERMANECE)).toEqual({
      repite: true,
      bloqueo: null,
    });
  });

  it('el valor histórico NO_PROMOVIDO también repite el grado', () => {
    expect(evaluarResultadoPromocion(tipo_resultado_promocion.NO_PROMOVIDO).repite).toBe(true);
  });

  it('REQUIERE_RECUPERACION bloquea la continuidad', () => {
    const destino = evaluarResultadoPromocion(tipo_resultado_promocion.REQUIERE_RECUPERACION);
    expect(destino.bloqueo).toContain('recuperación');
  });

  it('PENDIENTE_VALIDACION bloquea la continuidad', () => {
    const destino = evaluarResultadoPromocion(tipo_resultado_promocion.PENDIENTE_VALIDACION);
    expect(destino.bloqueo).toContain('pendiente de validación');
  });

  it('sin resultado académico deja la decisión al administrador', () => {
    expect(evaluarResultadoPromocion(null)).toEqual({ repite: false, bloqueo: null });
  });
});
