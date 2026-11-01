import { describe, expect, it } from 'vitest';
import type { HojaEvaluable, ResultadoEstudianteCompetencia } from './puertos-finalizacion.js';
import { CodigoBloqueoFinalizacion, evaluarFinalizacion } from './validacion-finalizacion.js';

const hoja = (id: string, estado: HojaEvaluable['estado'] = 'HABILITADO'): HojaEvaluable => ({
  id,
  titulo: `Hoja ${id}`,
  estado,
  competenciaId: 'c1',
  competencia: 'Competencia 1',
});

function resultado(
  estado: ResultadoEstudianteCompetencia['estado'],
  extra: Partial<ResultadoEstudianteCompetencia> = {},
): ResultadoEstudianteCompetencia {
  return {
    matriculaId: 'm1',
    estudiante: 'Pérez, Ana',
    competenciaId: 'c1',
    competencia: 'Competencia 1',
    estado,
    hojasPendientes: [],
    hojasNoVerificables: [],
    ...extra,
  };
}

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

describe('evaluarFinalizacion con resultados oficiales de A3', () => {
  const configurada = {
    estadoConfiguracion: 'CONFIGURADA' as const,
    esEvaluable: true,
    competencias: [{ id: 'c1', nombre: 'Competencia 1' }],
    observaciones: [],
  };
  const cubierta = { hojas: [hoja('a')], competenciasSinHojas: [] };

  it('CALIFICADO y EXONERADO_SIN_NOTA no bloquean', () => {
    const r = evaluarFinalizacion(configurada, cubierta, [
      resultado('CALIFICADO'),
      resultado('EXONERADO_SIN_NOTA', { matriculaId: 'm2' }),
    ]);
    expect(r.puedeFinalizar).toBe(true);
    expect(r.resumen).toEqual(expect.objectContaining({ calificados: 1, exonerados: 1 }));
  });

  it('PENDIENTE identifica al estudiante y la hoja, y pide habilitar un borrador', () => {
    const r = evaluarFinalizacion(configurada, cubierta, [
      resultado('PENDIENTE', {
        hojasPendientes: [{ id: 'a', titulo: 'Hoja a', estado: 'BORRADOR' }],
      }),
    ]);
    expect(r.motivos).toEqual([
      expect.objectContaining({
        codigo: CodigoBloqueoFinalizacion.NOTA_PENDIENTE,
        estudiante: 'Pérez, Ana',
        hojas: ['Hoja a'],
        mensaje: expect.stringContaining('en borrador, habilítala'),
      }),
    ]);
  });

  it('NO_VERIFICABLE bloquea con el motivo de PV-05', () => {
    const r = evaluarFinalizacion(configurada, cubierta, [
      resultado('NO_VERIFICABLE', {
        hojasNoVerificables: [{ id: 'a', titulo: 'Hoja a', motivo: 'Autorización parcial' }],
      }),
    ]);
    expect(r.puedeFinalizar).toBe(false);
    expect(r.motivos[0]).toEqual(
      expect.objectContaining({
        codigo: CodigoBloqueoFinalizacion.EXONERACION_NO_VERIFICABLE,
        hojas: ['Hoja a'],
      }),
    );
  });

  it('PENDIENTE sin detalle de hojas igual bloquea por falta de resultado oficial', () => {
    const r = evaluarFinalizacion(configurada, cubierta, [resultado('PENDIENTE')]);
    expect(r.puedeFinalizar).toBe(false);
    expect(r.motivos[0].mensaje).toContain('no tiene resultado oficial');
  });

  it('una competencia sin hojas no repite un motivo por cada estudiante', () => {
    const r = evaluarFinalizacion(
      configurada,
      { hojas: [], competenciasSinHojas: [{ id: 'c1', nombre: 'Competencia 1' }] },
      [resultado('PENDIENTE'), resultado('PENDIENTE', { matriculaId: 'm2' })],
    );
    expect(r.motivos).toHaveLength(1);
    expect(r.motivos[0].codigo).toBe(CodigoBloqueoFinalizacion.COMPETENCIA_SIN_HOJAS);
  });
});
