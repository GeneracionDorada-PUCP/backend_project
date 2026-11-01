import { ConflictException } from '@nestjs/common';
import { estado_evidencia, estado_periodo, tipo_registro } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { ConsolidacionNotasService } from './consolidacion-notas.service.js';

const CUENTA = '11111111-1111-4111-8111-111111111111';
const ASIGNACION = '22222222-2222-4222-8222-222222222222';
const PERIODO = '33333333-3333-4333-8333-333333333333';
const MATRICULA = '44444444-4444-4444-8444-444444444444';

function crearServicio(estado: estado_periodo = estado_periodo.ABIERTO) {
  const padre = {
    id: 'padre',
    entregable_padre_id: null,
    competencia_id: 'competencia',
    competencia: { id: 'competencia', nombre: 'Matemática' },
    other_entregable: [{ id: 'hoja' }],
    evidencia: [],
  };
  const hoja = {
    id: 'hoja',
    entregable_padre_id: 'padre',
    competencia_id: null,
    competencia: null,
    other_entregable: [],
    evidencia: [
      {
        id: 'evidencia',
        matricula_id: MATRICULA,
        estado: estado_evidencia.CALIFICADA,
        nota_original: 16,
        nivel_logro_id: 'nivel-a',
        nivel_logro: { nombre: 'A', valor_ordinal: 3 },
      },
    ],
  };
  const base = {
    cuenta_usuario: { findUnique: vi.fn().mockResolvedValue({ persona_id: 'persona' }) },
    docente: { findFirst: vi.fn().mockResolvedValue({ id: 'docente' }) },
    asignacion_curso: {
      findUnique: vi.fn().mockResolvedValue({
        docente_id: 'docente',
        horario: {
          seccion_grado_anio_id: 'seccion',
          seccion_grado_anio: { anio_escolar_id: 'anio' },
        },
      }),
    },
    periodo_academico: {
      findUnique: vi.fn().mockResolvedValue({ estado, anio_escolar_id: 'anio' }),
    },
    anio_escolar: {
      findUnique: vi.fn().mockResolvedValue({
        anio: 2026,
        configuracion_evaluacion: {
          tipo_registro: tipo_registro.CUANTITATIVO,
          equivalencia_nivel_logro: [
            {
              nivel_logro_id: 'nivel-c',
              valor_minimo: 0,
              valor_maximo: 10,
              nivel_logro: { nombre: 'C', valor_ordinal: 1 },
            },
            {
              nivel_logro_id: 'nivel-a',
              valor_minimo: 14,
              valor_maximo: 17,
              nivel_logro: { nombre: 'A', valor_ordinal: 3 },
            },
          ],
        },
      }),
    },
    matricula: { findMany: vi.fn().mockResolvedValue([{ id: MATRICULA }]) },
    entregable: { findMany: vi.fn().mockResolvedValue([padre, hoja]) },
    estado_asignacion_periodo: { findUnique: vi.fn().mockResolvedValue(null) },
    nota_competencia_periodo: {
      upsert: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
    },
    $executeRaw: vi.fn().mockResolvedValue(1),
  };
  const prisma = {
    ...base,
    $transaction: vi.fn(async (callback: (tx: typeof base) => Promise<unknown>) => callback(base)),
  };
  const competencias = {
    consultar: vi
      .fn()
      .mockResolvedValue({
        estadoConfiguracion: 'CONFIGURADA',
        competencias: [{ id: 'competencia', nombre: 'Matemática' }],
        observaciones: [],
      }),
  };
  const exoneraciones = {
    verificarCoberturaExoneracion: vi.fn().mockResolvedValue({ resultado: 'NO_APLICA' }),
  };
  return {
    servicio: new ConsolidacionNotasService(
      prisma as unknown as PrismaService,
      competencias as never,
      exoneraciones as never,
    ),
    prisma,
    base,
    competencias,
    exoneraciones,
  };
}

describe('ConsolidacionNotasService', () => {
  it('hereda la competencia del padre y no cuenta el padre como evidencia adicional', async () => {
    const { servicio } = crearServicio();
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados).toHaveLength(1);
    expect(respuesta.resultados[0]).toMatchObject({
      matriculaId: MATRICULA,
      competenciaId: 'competencia',
      entregablesAplicables: 1,
      promedioExacto: '16',
      nivelLogro: { nombre: 'A' },
    });
  });

  it('rechaza guardar cuando el periodo no está abierto', async () => {
    const { servicio, prisma } = crearServicio(estado_periodo.CERRADO);
    await expect(servicio.guardar(ASIGNACION, PERIODO, CUENTA)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it('persiste mediante upsert y no crea duplicados al repetir la operación', async () => {
    const { servicio, base } = crearServicio();
    await servicio.guardar(ASIGNACION, PERIODO, CUENTA);
    await servicio.guardar(ASIGNACION, PERIODO, CUENTA);
    expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledTimes(2);
    expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          matricula_id_competencia_id_periodo_academico_id: {
            matricula_id: MATRICULA,
            competencia_id: 'competencia',
            periodo_academico_id: PERIODO,
          },
        },
      }),
    );
  });

  it('permite consultar con ausencia de fila de finalización, que equivale a EN_PROCESO', async () => {
    const { servicio, base } = crearServicio();
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(base.estado_asignacion_periodo.findUnique).toHaveBeenCalled();
    expect(respuesta.resultados[0].estado).toBe('CALIFICADO');
  });

  it('mantiene pendiente una competencia exigible sin hojas evaluables', async () => {
    const { servicio, base, competencias } = crearServicio();
    base.entregable.findMany.mockResolvedValue([]);
    competencias.consultar.mockResolvedValue({
      estadoConfiguracion: 'CONFIGURADA',
      competencias: [{ id: 'competencia', nombre: 'Matemática' }],
      observaciones: [],
    });
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados[0]).toMatchObject({
      estado: 'PENDIENTE',
      faltantes: ['SIN_HOJAS_EVALUABLES'],
    });
    expect(respuesta.completo).toBe(false);
  });

  it('excluye una evidencia con exoneración autorizada y guarda SIN_NOTA si todas aplican', async () => {
    const { servicio, base, exoneraciones } = crearServicio();
    exoneraciones.verificarCoberturaExoneracion.mockResolvedValue({ resultado: 'APLICA' });
    const respuesta = await servicio.guardar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados[0].estado).toBe('EXONERADO_SIN_NOTA');
    expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ nivel_logro_id: null }) }),
    );
  });

  it('no consolida definitivamente una evidencia con exoneración no verificable', async () => {
    const { servicio, exoneraciones } = crearServicio();
    exoneraciones.verificarCoberturaExoneracion.mockResolvedValue({ resultado: 'NO_VERIFICABLE' });
    const respuesta = await servicio.previsualizar(ASIGNACION, PERIODO, CUENTA);
    expect(respuesta.resultados[0].estado).toBe('NO_VERIFICABLE');
    expect(respuesta.resultados[0].nivelLogro).toBeNull();
  });

  it('mantiene resultados independientes para los cuatro bimestres', async () => {
    const { servicio, base } = crearServicio();
    const periodos = [
      '33333333-3333-4333-8333-333333333331',
      '33333333-3333-4333-8333-333333333332',
      '33333333-3333-4333-8333-333333333333',
      '33333333-3333-4333-8333-333333333334',
    ];
    for (const periodo of periodos) await servicio.guardar(ASIGNACION, periodo, CUENTA);
    expect(base.nota_competencia_periodo.upsert).toHaveBeenCalledTimes(4);
    expect(
      base.nota_competencia_periodo.upsert.mock.calls.map(
        (llamada) =>
          llamada[0].where.matricula_id_competencia_id_periodo_academico_id.periodo_academico_id,
      ),
    ).toEqual(periodos);
  });
});
