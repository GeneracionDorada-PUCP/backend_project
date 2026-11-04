import { estado_evidencia, tipo_registro } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import type { EvidenciaEvaluable } from '../../consolidacion-notas/dominio/consolidacion-notas.js';
import { calcularAvanceHoja, resumirAvanceCurso } from './avance-calificaciones.js';

const calificada: EvidenciaEvaluable = {
  estado: estado_evidencia.CALIFICADA,
  nota_original: 15,
  nivel_logro_id: null,
};

describe('calcularAvanceHoja', () => {
  it('separa calificados, pendientes, exonerados y no verificables', () => {
    const avance = calcularAvanceHoja(
      ['m1', 'm2', 'm3', 'm4'],
      new Map([['m1', calificada]]),
      (matricula) => {
        if (matricula === 'm3') {
          return 'APLICA';
        }
        return matricula === 'm4' ? 'NO_VERIFICABLE' : 'NO_APLICA';
      },
      tipo_registro.CUANTITATIVO,
    );
    expect(avance).toEqual({
      total: 3,
      calificados: 1,
      exonerados: 1,
      pendientes: 1,
      noVerificables: 1,
      matriculasIncompletas: ['m2', 'm4'],
    });
  });

  it('un estado CALIFICADA sin el valor del régimen cuenta como pendiente', () => {
    const avance = calcularAvanceHoja(
      ['m1'],
      new Map([['m1', calificada]]),
      () => 'NO_APLICA',
      tipo_registro.CUALITATIVO,
    );
    expect(avance).toMatchObject({ calificados: 0, pendientes: 1 });
  });
});

describe('resumirAvanceCurso', () => {
  it('resume entregables y estudiantes completos con el porcentaje de registro', () => {
    const completa = calcularAvanceHoja(
      ['m1', 'm2'],
      new Map([
        ['m1', calificada],
        ['m2', calificada],
      ]),
      () => 'NO_APLICA',
      tipo_registro.CUANTITATIVO,
    );
    const parcial = calcularAvanceHoja(
      ['m1', 'm2'],
      new Map([['m1', calificada]]),
      () => 'NO_APLICA',
      tipo_registro.CUANTITATIVO,
    );

    expect(resumirAvanceCurso([completa, parcial], ['m1', 'm2'])).toEqual({
      entregablesCompletos: 1,
      estudiantesCompletos: 1,
      registrosCalificados: 3,
      registrosExigidos: 4,
      exonerados: 0,
      porcentaje: 75,
    });
  });

  it('sin hojas no da por completo a nadie ni marca 100 %', () => {
    expect(resumirAvanceCurso([], ['m1'])).toMatchObject({
      estudiantesCompletos: 0,
      porcentaje: 0,
    });
  });

  it('no redondea a 100 % mientras falte un registro', () => {
    const avance = calcularAvanceHoja(
      Array.from({ length: 300 }, (_, i) => `m${i}`),
      new Map(Array.from({ length: 299 }, (_, i) => [`m${i}`, calificada])),
      () => 'NO_APLICA',
      tipo_registro.CUANTITATIVO,
    );
    expect(resumirAvanceCurso([avance], []).porcentaje).toBe(99);
  });
});
