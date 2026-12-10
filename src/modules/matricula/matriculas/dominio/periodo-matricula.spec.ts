import { describe, expect, it } from 'vitest';

import { evaluarPeriodoMatricula, formatearFechaPeriodo } from './periodo-matricula.js';

const fecha = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const ANIO = {
  anio: 2027,
  fecha_inicio_matricula: fecha('2026-12-01'),
  fecha_fin_matricula: fecha('2027-02-28'),
};

describe('evaluarPeriodoMatricula', () => {
  it('sin periodo registrado no restringe la matrícula', () => {
    const resultado = evaluarPeriodoMatricula(
      { anio: 2026, fecha_inicio_matricula: null, fecha_fin_matricula: null },
      fecha('2026-11-27'),
    );
    expect(resultado).toEqual({ abierto: true, motivo: null });
  });

  it('está abierto el primer día, en medio y el último día del periodo', () => {
    for (const hoy of ['2026-12-01', '2027-01-15', '2027-02-28']) {
      expect(evaluarPeriodoMatricula(ANIO, fecha(hoy)).abierto).toBe(true);
    }
  });

  it('antes del inicio explica cuándo se realiza la matrícula', () => {
    const resultado = evaluarPeriodoMatricula(ANIO, fecha('2026-11-30'));
    expect(resultado.abierto).toBe(false);
    expect(resultado.motivo).toBe(
      'La matrícula 2027 aún no empieza; se realiza del 01/12/2026 al 28/02/2027',
    );
  });

  it('después del fin indica que el periodo terminó', () => {
    const resultado = evaluarPeriodoMatricula(ANIO, fecha('2027-03-01'));
    expect(resultado.abierto).toBe(false);
    expect(resultado.motivo).toContain('terminó');
  });
});

describe('formatearFechaPeriodo', () => {
  it('muestra la fecha como DD/MM/AAAA', () => {
    expect(formatearFechaPeriodo(fecha('2027-02-05'))).toBe('05/02/2027');
  });
});
