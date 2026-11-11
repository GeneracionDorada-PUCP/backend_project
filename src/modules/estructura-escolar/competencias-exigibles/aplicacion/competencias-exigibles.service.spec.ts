import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { CompetenciasExigiblesService } from './competencias-exigibles.service.js';

const ASIGNACION = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const GRADO_UNO = '11111111-1111-4111-8111-111111111111';
const GRADO_DOS = '22222222-2222-4222-8222-222222222222';
const COMPONENTE = '33333333-3333-4333-8333-333333333333';
const AREA = '44444444-4444-4444-8444-444444444444';
const AREA_OTRA = '55555555-5555-4555-8555-555555555555';

function crearPrisma({
  gradoId = GRADO_UNO,
  areaId = AREA as string | null,
  oferta = [] as unknown[],
} = {}) {
  return {
    asignacion_curso: {
      findUnique: vi.fn().mockResolvedValue({
        horario: { seccion_grado_anio: { anio_escolar_id: 'anio-2026', grado_id: gradoId } },
        docente_componente: {
          componente_curricular: { id: COMPONENTE, area_curricular_id: areaId },
        },
      }),
    },
    componente_grado: {
      findUnique: vi.fn().mockResolvedValue({
        componente_grado_competencia: oferta,
        componente_curricular: { area_curricular_id: AREA },
      }),
    },
    competencia: { findFirst: vi.fn() },
    componente_grado_competencia: { create: vi.fn() },
  };
}

function competencia(id: string, areaCurricularId = AREA, ciclo = 'VI') {
  return {
    ciclo_aplicable: ciclo,
    competencia: {
      id,
      nombre: `Competencia ${id}`,
      descripcion: null,
      ciclo,
      area_curricular_id: areaCurricularId,
    },
  };
}

describe('CompetenciasExigiblesService', () => {
  it('devuelve dos competencias configuradas para el grado de la asignación', async () => {
    const prisma = crearPrisma({ oferta: [competencia('c-1'), competencia('c-2')] });
    const respuesta = await new CompetenciasExigiblesService(prisma as never).consultar(ASIGNACION);

    expect(respuesta.estadoConfiguracion).toBe('CONFIGURADA');
    expect(respuesta.esEvaluable).toBe(true);
    expect(respuesta.competencias.map((item) => item.id)).toEqual(['c-1', 'c-2']);
    expect(prisma.componente_grado.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          componente_curricular_id_grado_id: {
            componente_curricular_id: COMPONENTE,
            grado_id: GRADO_UNO,
          },
        },
      }),
    );
  });

  it('distingue un componente sin área como no evaluable', async () => {
    const prisma = crearPrisma({ areaId: null });
    const respuesta = await new CompetenciasExigiblesService(prisma as never).consultar(ASIGNACION);

    expect(respuesta).toMatchObject({
      esEvaluable: false,
      estadoConfiguracion: 'NO_EVALUABLE',
      competencias: [],
    });
    expect(prisma.componente_grado.findUnique).not.toHaveBeenCalled();
  });

  it('distingue la oferta sin competencias como incompleta', async () => {
    const prisma = crearPrisma({ oferta: [] });
    const respuesta = await new CompetenciasExigiblesService(prisma as never).consultar(ASIGNACION);

    expect(respuesta).toMatchObject({
      esEvaluable: true,
      estadoConfiguracion: 'INCOMPLETA',
      competencias: [],
    });
  });

  it('no comparte el conjunto de competencias entre dos grados', async () => {
    const primero = crearPrisma({ gradoId: GRADO_UNO, oferta: [competencia('c-grado-1')] });
    const segundo = crearPrisma({ gradoId: GRADO_DOS, oferta: [competencia('c-grado-2')] });
    const servicioUno = new CompetenciasExigiblesService(primero as never);
    const servicioDos = new CompetenciasExigiblesService(segundo as never);

    await expect(servicioUno.consultar(ASIGNACION)).resolves.toMatchObject({
      competencias: [{ id: 'c-grado-1' }],
    });
    await expect(servicioDos.consultar(ASIGNACION)).resolves.toMatchObject({
      competencias: [{ id: 'c-grado-2' }],
    });
  });

  it('omite asociaciones de otra área o ciclo y marca la configuración incompleta si no queda ninguna válida', async () => {
    const prisma = crearPrisma({
      oferta: [
        competencia('c-area', AREA_OTRA),
        { ...competencia('c-ciclo'), ciclo_aplicable: 'VII' },
      ],
    });
    const respuesta = await new CompetenciasExigiblesService(prisma as never).consultar(ASIGNACION);

    expect(respuesta.estadoConfiguracion).toBe('INCOMPLETA');
    expect(respuesta.competencias).toHaveLength(0);
    expect(respuesta.observaciones).toHaveLength(2);
  });

  it('rechaza una asignación inexistente', async () => {
    const prisma = crearPrisma();
    prisma.asignacion_curso.findUnique.mockResolvedValue(null);

    await expect(
      new CompetenciasExigiblesService(prisma as never).consultar(ASIGNACION),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('valida área y ciclo al asociar una competencia y no inventa asignaciones', async () => {
    const prisma = crearPrisma();
    const competenciaMock = {
      id: 'c-1',
      area_curricular_id: AREA,
      ciclo: 'VI',
      fecha_eliminacion: null,
    };
    prisma.competencia.findFirst.mockResolvedValue(competenciaMock);
    prisma.componente_grado_competencia.create.mockResolvedValue({});
    const servicio = new CompetenciasExigiblesService(prisma as never);

    await expect(
      servicio.asociar({
        componenteCurricularId: COMPONENTE,
        gradoId: GRADO_UNO,
        competenciaId: 'c-1',
        cicloAplicable: 'VI',
      }),
    ).resolves.toEqual({});
    expect(prisma.componente_grado_competencia.create).toHaveBeenCalledTimes(1);
    expect(prisma.componente_grado_competencia.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ competencia_id: 'c-1' }) }),
    );
  });

  it('rechaza una competencia de otra área o ciclo incorrecto', async () => {
    const prisma = crearPrisma();
    prisma.competencia.findFirst.mockResolvedValue({
      id: 'c-1',
      area_curricular_id: AREA_OTRA,
      ciclo: 'VI',
    });
    const servicio = new CompetenciasExigiblesService(prisma as never);

    await expect(
      servicio.asociar({
        componenteCurricularId: COMPONENTE,
        gradoId: GRADO_UNO,
        competenciaId: 'c-1',
        cicloAplicable: 'VI',
      }),
    ).rejects.toBeInstanceOf(Error);
    expect(prisma.componente_grado_competencia.create).not.toHaveBeenCalled();

    prisma.competencia.findFirst.mockResolvedValue({
      id: 'c-1',
      area_curricular_id: AREA,
      ciclo: 'VI',
    });
    await expect(
      servicio.asociar({
        componenteCurricularId: COMPONENTE,
        gradoId: GRADO_UNO,
        competenciaId: 'c-1',
        cicloAplicable: 'VII',
      }),
    ).rejects.toBeInstanceOf(Error);
  });

  it('traduce una duplicidad de la clave compuesta a conflicto', async () => {
    const prisma = crearPrisma();
    prisma.competencia.findFirst.mockResolvedValue({
      id: 'c-1',
      area_curricular_id: AREA,
      ciclo: 'VI',
    });
    prisma.componente_grado_competencia.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicado', {
        code: 'P2002',
        clientVersion: '6.19.3',
      }),
    );

    await expect(
      new CompetenciasExigiblesService(prisma as never).asociar({
        componenteCurricularId: COMPONENTE,
        gradoId: GRADO_UNO,
        competenciaId: 'c-1',
        cicloAplicable: 'VI',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
