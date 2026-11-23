import { describe, expect, it } from 'vitest';
import { AccionMatriculaEstudiante, decidirAccionMatricula } from './matricula-estudiante.js';

const ABIERTOS = ['anio-2026', 'anio-2027'];

describe('decidirAccionMatricula', () => {
  it('sin matrícula en los años abiertos permite iniciarla', () => {
    expect(decidirAccionMatricula(ABIERTOS, [])).toBe(AccionMatriculaEstudiante.INICIAR);
  });

  it('con una matrícula en curso permite agregar la del otro año', () => {
    expect(decidirAccionMatricula(ABIERTOS, ['anio-2026'])).toBe(AccionMatriculaEstudiante.AGREGAR);
    expect(decidirAccionMatricula(ABIERTOS, ['anio-2027'])).toBe(AccionMatriculaEstudiante.AGREGAR);
  });

  it('con matrícula en el año en curso y en el por abrir ya no hay nada que agregar', () => {
    expect(decidirAccionMatricula(ABIERTOS, ['anio-2026', 'anio-2027'])).toBe(
      AccionMatriculaEstudiante.COMPLETA,
    );
  });

  it('las matrículas de años cerrados no cuentan', () => {
    expect(decidirAccionMatricula(ABIERTOS, ['anio-2025'])).toBe(AccionMatriculaEstudiante.INICIAR);
  });

  it('sin años abiertos no se puede matricular', () => {
    expect(decidirAccionMatricula([], [])).toBe(AccionMatriculaEstudiante.COMPLETA);
  });
});
