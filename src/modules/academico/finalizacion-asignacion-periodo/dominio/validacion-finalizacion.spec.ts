import { estado_evidencia, tipo_registro } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import type { HojaEvaluable } from './puertos-finalizacion.js';
import {
  CodigoBloqueoFinalizacion,
  clasificarResultadoEstudiante,
  estaCalificada,
  evaluarFinalizacion,
  type EvidenciaRegistrada,
  type HojaDelEstudiante,
} from './validacion-finalizacion.js';

const hoja = (id: string, estado: HojaEvaluable['estado'] = 'HABILITADO'): HojaEvaluable => ({
  id,
  titulo: `Hoja ${id}`,
  estado,
  competenciaId: 'c1',
  competencia: 'Competencia 1',
});

const calificada: EvidenciaRegistrada = {
  estado: estado_evidencia.CALIFICADA,
  notaOriginal: 15,
  nivelLogroId: null,
};

function item(
  id: string,
  evidencia: EvidenciaRegistrada | null,
  cobertura: HojaDelEstudiante['cobertura'] = 'NO_APLICA',
): HojaDelEstudiante {
  return { hoja: hoja(id), evidencia, cobertura, motivoCobertura: 'motivo PV-05' };
}

describe('estaCalificada', () => {
  it('exige nota en régimen cuantitativo y nivel de logro en cualitativo', () => {
    expect(estaCalificada(calificada, tipo_registro.CUANTITATIVO)).toBe(true);
    expect(estaCalificada(calificada, tipo_registro.CUALITATIVO)).toBe(false);
    expect(
      estaCalificada(
        { ...calificada, notaOriginal: null, nivelLogroId: 'ad' },
        tipo_registro.CUALITATIVO,
      ),
    ).toBe(true);
  });

  it('no cuenta una evidencia sin calificar ni una ausente', () => {
    expect(
      estaCalificada(
        { ...calificada, estado: estado_evidencia.PENDIENTE },
        tipo_registro.CUANTITATIVO,
      ),
    ).toBe(false);
    expect(estaCalificada(null, tipo_registro.CUANTITATIVO)).toBe(false);
  });
});

describe('clasificarResultadoEstudiante', () => {
  it('CALIFICADO cuando todas las hojas exigidas tienen nota', () => {
    const r = clasificarResultadoEstudiante(
      [item('a', calificada), item('b', calificada)],
      tipo_registro.CUANTITATIVO,
    );
    expect(r.estado).toBe('CALIFICADO');
  });

  it('PENDIENTE e identifica la hoja sin nota', () => {
    const r = clasificarResultadoEstudiante(
      [item('a', calificada), item('b', null)],
      tipo_registro.CUANTITATIVO,
    );
    expect(r.estado).toBe('PENDIENTE');
    expect(r.hojasPendientes.map((h) => h.id)).toEqual(['b']);
  });

  it('una exoneración válida (APLICA) excluye la hoja sin exigir nota', () => {
    const r = clasificarResultadoEstudiante(
      [item('a', calificada), item('b', null, 'APLICA')],
      tipo_registro.CUANTITATIVO,
    );
    expect(r.estado).toBe('CALIFICADO');
  });

  it('EXONERADO_SIN_NOTA cuando todas las hojas están exoneradas', () => {
    const r = clasificarResultadoEstudiante(
      [item('a', null, 'APLICA')],
      tipo_registro.CUANTITATIVO,
    );
    expect(r.estado).toBe('EXONERADO_SIN_NOTA');
  });

  it('NO_VERIFICABLE no es una exoneración válida aunque otras hojas tengan nota', () => {
    const r = clasificarResultadoEstudiante(
      [item('a', calificada), item('b', null, 'NO_VERIFICABLE')],
      tipo_registro.CUANTITATIVO,
    );
    expect(r.estado).toBe('NO_VERIFICABLE');
    expect(r.hojasNoVerificables[0].motivo).toBe('motivo PV-05');
  });
});

describe('evaluarFinalizacion', () => {
  const configurada = {
    estadoConfiguracion: 'CONFIGURADA' as const,
    esEvaluable: true,
    competencias: [{ id: 'c1', nombre: 'Competencia 1' }],
    observaciones: [],
  };

  it('permite finalizar sin motivos y resume los resultados', () => {
    const r = evaluarFinalizacion(configurada, { hojas: [hoja('a')], competenciasSinHojas: [] }, [
      {
        matriculaId: 'm1',
        estudiante: 'A',
        competenciaId: 'c1',
        competencia: 'Competencia 1',
        estado: 'EXONERADO_SIN_NOTA',
        hojasPendientes: [],
        hojasNoVerificables: [],
      },
    ]);
    expect(r.puedeFinalizar).toBe(true);
    expect(r.resumen).toEqual(expect.objectContaining({ estudiantes: 1, exonerados: 1 }));
  });

  it('usa el mensaje del contrato para una competencia sin hojas', () => {
    const r = evaluarFinalizacion(
      configurada,
      { hojas: [], competenciasSinHojas: [{ id: 'c1', nombre: 'Competencia 1' }] },
      [],
    );
    expect(r.puedeFinalizar).toBe(false);
    expect(r.motivos[0]).toEqual({
      codigo: CodigoBloqueoFinalizacion.COMPETENCIA_SIN_HOJAS,
      competencia: 'Competencia 1',
      mensaje:
        'La competencia "Competencia 1" no tiene entregables hoja asociados en este bimestre. ' +
        'Agrega al menos uno antes de finalizar el curso.',
    });
  });

  it('INCOMPLETA bloquea y explica lo que falta', () => {
    const r = evaluarFinalizacion(
      { ...configurada, estadoConfiguracion: 'INCOMPLETA', observaciones: ['Falta la oferta'] },
      null,
      [],
    );
    expect(r.puedeFinalizar).toBe(false);
    expect(r.motivos[0].mensaje).toContain('Falta la oferta');
  });

  it('NO_EVALUABLE sin resultados permite finalizar', () => {
    const r = evaluarFinalizacion(
      { ...configurada, estadoConfiguracion: 'NO_EVALUABLE', esEvaluable: false, competencias: [] },
      null,
      [],
    );
    expect(r.puedeFinalizar).toBe(true);
    expect(r.esEvaluable).toBe(false);
  });
});
