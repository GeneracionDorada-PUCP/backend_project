import { describe, expect, it } from 'vitest';
import { generarPeriodosSugeridos } from '../generar-periodos-sugeridos.js';

describe('generarPeriodosSugeridos', () => {
  it('genera 4 bimestres en estado POR_ABRIR para modalidad BIMESTRE', () => {
    const periodos = generarPeriodosSugeridos('2027-03-01', '2027-12-17', 'BIMESTRE');

    expect(periodos).toHaveLength(4);
    expect(periodos.map((p) => p.orden)).toEqual([1, 2, 3, 4]);

    for (const p of periodos) {
      expect(p.estado).toBe('POR_ABRIR');
      expect(p.fecha_cierre).toBeNull();
      expect(p.fecha_inicio.getTime()).toBeLessThan(p.fecha_fin.getTime());
    }

    // Cronológico y no superpuesto
    for (let i = 1; i < periodos.length; i++) {
      expect(periodos[i]!.fecha_inicio.getTime()).toBeGreaterThan(
        periodos[i - 1]!.fecha_fin.getTime(),
      );
    }

    // El primer periodo inicia el primer día y el último termina el último día
    expect(periodos[0]!.fecha_inicio.toISOString().slice(0, 10)).toBe('2027-03-01');
    expect(periodos[3]!.fecha_fin.toISOString().slice(0, 10)).toBe('2027-12-17');
  });

  it('genera 3 trimestres para modalidad TRIMESTRE en estado POR_ABRIR', () => {
    const periodos = generarPeriodosSugeridos('2027-03-01', '2027-12-17', 'TRIMESTRE');
    expect(periodos).toHaveLength(3);
    expect(periodos.every((p) => p.estado === 'POR_ABRIR' && p.fecha_cierre === null)).toBe(true);
  });

  it('genera 2 semestres para modalidad SEMESTRE en estado POR_ABRIR', () => {
    const periodos = generarPeriodosSugeridos('2027-03-01', '2027-12-17', 'SEMESTRE');
    expect(periodos).toHaveLength(2);
    expect(periodos.every((p) => p.estado === 'POR_ABRIR' && p.fecha_cierre === null)).toBe(true);
  });
});
