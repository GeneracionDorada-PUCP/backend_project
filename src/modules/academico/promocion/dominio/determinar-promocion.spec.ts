import { describe, expect, it } from 'vitest';
import { determinarPromocion, type AreaAnual, type NivelPromocion } from './determinar-promocion.js';

const areas = (niveles: string[][]): AreaAnual[] =>
  niveles.map((area, indice) => ({
    areaId: `a${indice}`,
    area: `Área ${indice + 1}`,
    competencias: area.map((nivel, competencia) => ({
      competenciaId: `${indice}-${competencia}`,
      competencia: 'Competencia',
      nivel: nivel as NivelPromocion,
    })),
  }));

describe('determinarPromocion', () => {
  it('promueve primero con B en la mitad de cada área', () => {
    expect(determinarPromocion(1, areas([['B', 'C'], ['B', 'C'], ['B', 'B']])).situacion).toBe(
      'PROMOVIDO',
    );
  });

  it('distingue más de la mitad para primero y mitad o más para segundo', () => {
    expect(determinarPromocion(1, areas([['C', 'B'], ['C', 'B'], ['C', 'B'], ['C', 'B']])).situacion).not.toBe('PERMANECE');
    expect(determinarPromocion(2, areas([['C', 'B'], ['C', 'B'], ['C', 'B'], ['C', 'B']])).situacion).toBe('PERMANECE');
  });

  it('requiere tres áreas A/AD para segundo', () => {
    expect(determinarPromocion(2, areas([['A', 'B'], ['AD', 'B'], ['B', 'B'], ['B', 'B']])).situacion).toBe('REQUIERE_RECUPERACION');
  });

  it('queda pendiente cuando falta una competencia anual', () => {
    const res = determinarPromocion(2, areas([['A', 'FALTA']]), ['Falta el resultado anual de X']);
    expect(res.situacion).toBe('PENDIENTE_VALIDACION');
    expect(res.detalle.areas[0]?.requiereAtencion).toBe(true);
    expect(res.detalle.areas[0]?.competencias[1]?.nivel).toBe('FALTA');
  });
});
