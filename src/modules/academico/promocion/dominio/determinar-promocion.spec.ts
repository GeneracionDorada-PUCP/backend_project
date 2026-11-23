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

  it('no marca requiereAtencion en área exonerada y no bloquea promoción', () => {
    const listaAreas: AreaAnual[] = [
      {
        areaId: 'mat',
        area: 'Matemática',
        competencias: [
          { competenciaId: 'c1', competencia: 'C1', nivel: 'A' },
          { competenciaId: 'c2', competencia: 'C2', nivel: 'B' },
        ],
      },
      {
        areaId: 'ef',
        area: 'Educación Física',
        exonerada: true,
        competencias: [
          { competenciaId: 'ef1', competencia: 'EF1', nivel: 'EXONERADO' },
          { competenciaId: 'ef2', competencia: 'EF2', nivel: 'EXONERADO' },
        ],
      },
    ];
    const res = determinarPromocion(1, listaAreas);
    expect(res.situacion).toBe('PROMOVIDO');
    const areaEf = res.detalle.areas.find((a) => a.areaId === 'ef');
    expect(areaEf?.requiereAtencion).toBe(false);
  });
});
