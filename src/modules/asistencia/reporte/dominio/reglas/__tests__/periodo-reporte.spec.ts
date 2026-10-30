import { describe, expect, it } from 'vitest';
import { ID_PERIODO_ANIO, type PeriodoAcademico } from '../../tipos/reporte.types.js';
import {
  elegirPeriodoPorDefecto,
  esPeriodoSeleccionable,
  fechaDeCorte,
  periodoDelAnio,
} from '../periodo-reporte.js';

const I: PeriodoAcademico = { id: 'p1', orden: 1, inicio: '2026-03-01', fin: '2026-04-30' };
const II: PeriodoAcademico = { id: 'p2', orden: 2, inicio: '2026-05-01', fin: '2026-06-28' };
const III: PeriodoAcademico = { id: 'p3', orden: 3, inicio: '2026-07-01', fin: '2026-08-28' };
const IV: PeriodoAcademico = { id: 'p4', orden: 4, inicio: '2026-09-01', fin: '2026-12-18' };
const BIMESTRES = [I, II, III, IV];

describe('esPeriodoSeleccionable', () => {
  it('un periodo que ya empezó se puede elegir', () => {
    expect(esPeriodoSeleccionable(II, '2026-10-29')).toBe(true);
  });

  it('el primer día del periodo ya se puede elegir', () => {
    expect(esPeriodoSeleccionable(IV, '2026-09-01')).toBe(true);
  });

  it('un periodo futuro no se puede elegir', () => {
    expect(esPeriodoSeleccionable(IV, '2026-08-31')).toBe(false);
  });
});

describe('elegirPeriodoPorDefecto', () => {
  it('devuelve el periodo que contiene hoy', () => {
    expect(elegirPeriodoPorDefecto(BIMESTRES, '2026-10-29')).toEqual(IV);
  });

  it('el último día de un periodo todavía es de ese periodo', () => {
    expect(elegirPeriodoPorDefecto(BIMESTRES, '2026-04-30')).toEqual(I);
  });

  it('entre dos bimestres devuelve el último que terminó', () => {
    expect(elegirPeriodoPorDefecto(BIMESTRES, '2026-06-30')).toEqual(II);
  });

  it('antes del primer bimestre no hay periodo', () => {
    expect(elegirPeriodoPorDefecto(BIMESTRES, '2026-02-20')).toBeNull();
  });

  it('después del último bimestre devuelve el último', () => {
    expect(elegirPeriodoPorDefecto(BIMESTRES, '2026-12-19')).toEqual(IV);
  });

  it('sin periodos no hay periodo', () => {
    expect(elegirPeriodoPorDefecto([], '2026-10-29')).toBeNull();
  });

  it('no depende del orden en que llegan los periodos', () => {
    expect(elegirPeriodoPorDefecto([IV, II, I, III], '2026-06-30')).toEqual(II);
  });
});

describe('fechaDeCorte', () => {
  it('dentro del periodo el corte es hoy', () => {
    expect(fechaDeCorte(IV, '2026-10-29')).toBe('2026-10-29');
  });

  it('en un periodo ya terminado el corte es su último día', () => {
    expect(fechaDeCorte(I, '2026-10-29')).toBe('2026-04-30');
  });
});

describe('periodoDelAnio', () => {
  it('va del inicio del primer bimestre al fin del último, aunque lleguen desordenados', () => {
    expect(periodoDelAnio([III, IV, I, II])).toEqual({
      id: ID_PERIODO_ANIO,
      orden: 0,
      inicio: '2026-03-01',
      fin: '2026-12-18',
    });
  });

  it('sin periodos no hay periodo del año', () => {
    expect(periodoDelAnio([])).toBeNull();
  });
});
