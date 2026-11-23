import { describe, expect, it } from 'vitest';
import { competenciasUnicas, coberturaAnualSuficiente, exoneracionCubreAnio, seleccionarNivelAnual, type NotaPeriodoAnual } from './seleccionar-nivel-anual.js';

const nota = (orden: number, estado: NotaPeriodoAnual['estado'], nivel: string | null, valorOrdinal: number | null): NotaPeriodoAnual => ({ orden, estado, nivel, valorOrdinal });

describe('seleccionarNivelAnual', () => {
  it('deduplica competencias compartidas para generar una sola consolidación por matrícula', () => {
    const componentes = [{ id: 'mat-1-comp-1', idCompetencia: 'comp-1' }, { id: 'mat-1-comp-1b', idCompetencia: 'comp-1' }];
    expect(competenciasUnicas(componentes.map(({ idCompetencia }) => ({ id: idCompetencia })))).toEqual([{ id: 'comp-1' }]);
  });
  it('elige el nivel válido más reciente por orden académico', () => {
    expect(seleccionarNivelAnual([
      nota(1, 'CALIFICADO', 'B', 2), nota(4, 'CALIFICADO', 'AD', 4),
      nota(2, 'CALIFICADO', 'A', 3), nota(3, 'CALIFICADO', 'A', 3),
    ])).toEqual({ nivel: 'AD', valorOrdinal: 4, periodoOrigen: 4 });
  });
  it('mantiene AD en C/B/A/AD aunque la moda sea un empate entre niveles anteriores', () => {
    expect(seleccionarNivelAnual([
      nota(1, 'CALIFICADO', 'C', 1),
      nota(2, 'CALIFICADO', 'B', 2),
      nota(3, 'CALIFICADO', 'A', 3),
      nota(4, 'CALIFICADO', 'AD', 4),
    ])).toEqual({ nivel: 'AD', valorOrdinal: 4, periodoOrigen: 4 });
  });
  it.each([
    [[nota(1, 'CALIFICADO', 'B', 2), nota(2, 'CALIFICADO', 'A', 3), nota(3, 'CALIFICADO', 'A', 3), nota(4, 'CALIFICADO', 'AD', 4)], 'AD', 4],
    [[nota(1, 'CALIFICADO', 'C', 1), nota(2, 'CALIFICADO', 'B', 2), nota(3, 'CALIFICADO', 'A', 3), nota(4, 'NO_TRABAJADA', null, null)], 'A', 3],
    [[nota(1, 'CALIFICADO', 'B', 2), nota(2, 'CALIFICADO', 'A', 3), nota(3, 'NO_TRABAJADA', null, null), nota(4, 'NO_TRABAJADA', null, null)], 'A', 2],
    [[nota(1, 'CALIFICADO', 'B', 2), nota(2, 'CALIFICADO', 'B', 2), nota(3, 'CALIFICADO', 'C', 1), nota(4, 'CALIFICADO', 'C', 1)], 'C', 4],
  ])('resuelve ejemplo anual %# por orden del periodo', (notas, nivel, periodoOrigen) => {
    expect(seleccionarNivelAnual(notas as NotaPeriodoAnual[])).toEqual({ nivel, valorOrdinal: nivel === 'AD' ? 4 : nivel === 'A' ? 3 : nivel === 'B' ? 2 : 1, periodoOrigen });
  });
  it('salta los periodos declarados no trabajados', () => {
    expect(seleccionarNivelAnual([
      nota(4, 'NO_TRABAJADA', null, null), nota(3, 'CALIFICADO', 'A', 3),
    ])).toEqual({ nivel: 'A', valorOrdinal: 3, periodoOrigen: 3 });
  });
  it('bloquea si el último periodo trabajado sigue pendiente o no verificable', () => {
    expect(seleccionarNivelAnual([
      nota(2, 'CALIFICADO', 'A', 3), nota(3, 'PENDIENTE', null, null),
    ])).toEqual({ bloqueo: 'ULTIMO_PERIODO_PENDIENTE', periodo: 3 });
    expect(seleccionarNivelAnual([nota(3, 'NO_VERIFICABLE', null, null)])).toEqual({
      bloqueo: 'ULTIMO_PERIODO_PENDIENTE', periodo: 3,
    });
  });
  it('omite un periodo sin registro al seleccionar el ultimo nivel valido', () => {
    expect(seleccionarNivelAnual([nota(2, 'CALIFICADO', 'A', 3)], [1, 2, 3])).toEqual({
      nivel: 'A', valorOrdinal: 3, periodoOrigen: 2,
    });
  });
  it('nunca inventa C cuando no existe nivel válido', () => {
    expect(seleccionarNivelAnual([nota(1, 'NO_TRABAJADA', null, null)])).toEqual({
      bloqueo: 'SIN_NIVEL_VALIDO', periodo: null,
    });
  });
  it('exige dos periodos distintos con nivel y reconoce una exoneración anual autorizada completa sin nivel', () => {
    expect(coberturaAnualSuficiente([nota(4, 'CALIFICADO', 'A', 3)])).toBe(false);
    expect(coberturaAnualSuficiente([nota(2, 'CALIFICADO', 'A', 3), nota(4, 'CALIFICADO', 'C', 1)])).toBe(true);
    const competencia = { id: 'comp-1', areaCurricularId: 'area-1' };
    const anio = { fechaInicio: '2026-03-01', fechaFin: '2026-12-20' };
    expect(exoneracionCubreAnio({ estado: 'AUTORIZADA', alcance: 'COMPETENCIA', areaCurricularId: 'area-1', competenciaId: 'comp-1', fechaInicio: '2026-03-01', fechaFin: '2026-12-20' }, competencia, anio)).toBe(true);
    expect(exoneracionCubreAnio({ estado: 'AUTORIZADA', alcance: 'COMPETENCIA', areaCurricularId: 'area-1', competenciaId: 'comp-1', fechaInicio: '2026-05-01', fechaFin: '2026-12-20' }, competencia, anio)).toBe(false);
  });
});
