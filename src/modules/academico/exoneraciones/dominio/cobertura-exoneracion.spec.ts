import { alcance_exoneracion } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  resolverCoberturaExoneracion,
  type AutorizacionExoneracion,
  type ObjetivoCobertura,
} from './cobertura-exoneracion.js';
import { ExoneracionesService } from '../aplicacion/exoneraciones.service.js';

const objetivo: ObjetivoCobertura = {
  entregableIds: ['hoja', 'padre'],
  competenciaId: 'competencia-heredada',
  fechaInicio: new Date('2026-03-01T00:00:00.000Z'),
  fechaFin: new Date('2026-05-31T00:00:00.000Z'),
};

function autorizacion(extra: Partial<AutorizacionExoneracion>): AutorizacionExoneracion {
  return {
    id: 'exo',
    alcance: alcance_exoneracion.AREA,
    competencia_id: null,
    entregable_id: null,
    fecha_inicio: new Date('2026-03-01T00:00:00.000Z'),
    fecha_fin: null,
    ...extra,
  };
}

describe('resolverCoberturaExoneracion', () => {
  it('AREA cubre cualquier hoja del área', () => {
    expect(resolverCoberturaExoneracion([autorizacion({})], objetivo)).toMatchObject({
      resultado: 'APLICA',
      alcance: alcance_exoneracion.AREA,
    });
  });

  it('COMPETENCIA cubre la hoja cuya competencia es heredada del padre', () => {
    const competencia = autorizacion({
      alcance: alcance_exoneracion.COMPETENCIA,
      competencia_id: 'competencia-heredada',
    });
    expect(resolverCoberturaExoneracion([competencia], objetivo).resultado).toBe('APLICA');
  });

  it('COMPETENCIA de otra competencia no cubre la hoja', () => {
    const otra = autorizacion({ alcance: alcance_exoneracion.COMPETENCIA, competencia_id: 'otra' });
    expect(resolverCoberturaExoneracion([otra], objetivo).resultado).toBe('NO_APLICA');
  });

  it('ENTREGABLE cubre la hoja y también las hojas de un padre autorizado', () => {
    const hoja = autorizacion({ alcance: alcance_exoneracion.ENTREGABLE, entregable_id: 'hoja' });
    const padre = autorizacion({ alcance: alcance_exoneracion.ENTREGABLE, entregable_id: 'padre' });
    expect(resolverCoberturaExoneracion([hoja], objetivo).resultado).toBe('APLICA');
    expect(resolverCoberturaExoneracion([padre], objetivo).resultado).toBe('APLICA');
  });

  it('ENTREGABLE de otro entregable no cubre la hoja', () => {
    const otro = autorizacion({ alcance: alcance_exoneracion.ENTREGABLE, entregable_id: 'otro' });
    expect(resolverCoberturaExoneracion([otro], objetivo).resultado).toBe('NO_APLICA');
  });

  it.each([
    alcance_exoneracion.AREA,
    alcance_exoneracion.COMPETENCIA,
    alcance_exoneracion.ENTREGABLE,
  ])('una autorización %s parcial es NO_VERIFICABLE, no una exoneración válida', (alcance) => {
    const parcial = autorizacion({
      alcance,
      competencia_id: 'competencia-heredada',
      entregable_id: 'hoja',
      fecha_inicio: new Date('2026-04-15T00:00:00.000Z'),
    });
    expect(resolverCoberturaExoneracion([parcial], objetivo)).toMatchObject({
      resultado: 'NO_VERIFICABLE',
      alcance,
    });
  });

  it('una autorización completa prevalece sobre una parcial', () => {
    const parcial = autorizacion({
      id: 'parcial',
      fecha_inicio: new Date('2026-04-15T00:00:00.000Z'),
    });
    const completa = autorizacion({
      id: 'completa',
      alcance: alcance_exoneracion.ENTREGABLE,
      entregable_id: 'hoja',
    });
    expect(resolverCoberturaExoneracion([parcial, completa], objetivo).exoneracionId).toBe(
      'completa',
    );
  });
});

describe('ExoneracionesService.verificarCoberturasPorLote', () => {
  const consulta = {
    areaCurricularId: 'area',
    fechaInicio: objetivo.fechaInicio,
    fechaFin: objetivo.fechaFin,
    matriculaIds: ['m1', 'm2'],
    hojas: [{ id: 'hoja', competenciasIds: ['competencia-heredada'], ancestroIds: ['padre'] }],
  };

  it('resuelve cada matrícula y hoja con una sola consulta', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        ...autorizacion({
          alcance: alcance_exoneracion.COMPETENCIA,
          competencia_id: 'competencia-heredada',
        }),
        matricula_id: 'm1',
      },
    ]);
    const service = new ExoneracionesService({} as never);

    const coberturas = await service.verificarCoberturasPorLote(
      { exoneracion: { findMany } } as never,
      consulta,
    );

    expect(findMany).toHaveBeenCalledOnce();
    expect(coberturas.get('m1:hoja')?.resultado).toBe('APLICA');
    expect(coberturas.get('m2:hoja')?.resultado).toBe('NO_APLICA');
  });

  it('una hoja con varias competencias solo queda exonerada si todas lo están', async () => {
    const exonerada = (competencia_id: string, matricula_id: string) => ({
      ...autorizacion({ alcance: alcance_exoneracion.COMPETENCIA, competencia_id }),
      matricula_id,
    });
    const findMany = vi
      .fn()
      .mockResolvedValue([exonerada('c1', 'm1'), exonerada('c1', 'm2'), exonerada('c2', 'm2')]);
    const service = new ExoneracionesService({} as never);

    const coberturas = await service.verificarCoberturasPorLote(
      { exoneracion: { findMany } } as never,
      {
        ...consulta,
        hojas: [
          { id: 'hoja', competenciasIds: ['c1', 'c2'], ancestroIds: [] },
          { id: 'hoja', clave: 'hoja:c1', competenciasIds: ['c1'], ancestroIds: [] },
        ],
      },
    );

    // m1 está exonerado solo de c1: la nota se sigue exigiendo para c2
    expect(coberturas.get('m1:hoja')?.resultado).toBe('NO_APLICA');
    expect(coberturas.get('m1:hoja:c1')?.resultado).toBe('APLICA');
    expect(coberturas.get('m2:hoja')?.resultado).toBe('APLICA');
  });

  it('sin área curricular no se puede verificar ninguna exoneración', async () => {
    const findMany = vi.fn();
    const service = new ExoneracionesService({} as never);

    const coberturas = await service.verificarCoberturasPorLote(
      { exoneracion: { findMany } } as never,
      { ...consulta, areaCurricularId: null },
    );

    expect(findMany).not.toHaveBeenCalled();
    expect(coberturas.get('m1:hoja')?.resultado).toBe('NO_VERIFICABLE');
  });
});
