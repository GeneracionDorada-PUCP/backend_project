import { describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { Prisma, alcance_exoneracion, estado_exoneracion } from '@prisma/client';
import { ExoneracionesService } from './exoneraciones.service.js';

const IDS = {
  matricula: '11111111-1111-4111-8111-111111111111',
  entregable: '22222222-2222-4222-8222-222222222222',
  periodo: '33333333-3333-4333-8333-333333333333',
  area: '44444444-4444-4444-8444-444444444444',
  exoneracion: '55555555-5555-4555-8555-555555555555',
};

const periodo = {
  anio_escolar_id: 'anio-2026',
  fecha_inicio: new Date('2026-03-01T00:00:00.000Z'),
  fecha_fin: new Date('2026-05-31T00:00:00.000Z'),
};

function prismaParaCobertura(exoneraciones: unknown[]) {
  return {
    entregable: {
      findUnique: vi.fn().mockResolvedValue({
        competencia_id: null,
        periodo_academico_id: IDS.periodo,
        periodo_academico: periodo,
        asignacion_curso: {
          horario: { seccion_grado_anio_id: 'seccion-1' },
          docente_componente: { componente_curricular: { area_curricular_id: IDS.area } },
        },
      }),
    },
    matricula: {
      findUnique: vi.fn().mockResolvedValue({
        anio_escolar_id: 'anio-2026',
        seccion_grado_anio_id: 'seccion-1',
      }),
    },
    periodo_academico: { findUnique: vi.fn().mockResolvedValue(periodo) },
    exoneracion: { findMany: vi.fn().mockResolvedValue(exoneraciones) },
  };
}

function autorizada(overrides: Record<string, unknown> = {}) {
  return {
    id: IDS.exoneracion,
    alcance: alcance_exoneracion.AREA,
    fecha_inicio: new Date('2026-03-01T00:00:00.000Z'),
    fecha_fin: new Date('2026-05-31T00:00:00.000Z'),
    ...overrides,
  };
}

describe('ExoneracionesService.verificarCoberturaExoneracion', () => {
  it('aplica una autorización de área que cubre todo el período', async () => {
    const service = new ExoneracionesService(prismaParaCobertura([autorizada()]) as never);

    await expect(
      service.verificarCoberturaExoneracion(IDS.matricula, IDS.entregable, IDS.periodo),
    ).resolves.toMatchObject({ resultado: 'APLICA', exoneracionId: IDS.exoneracion });
  });

  it.each([
    estado_exoneracion.PENDIENTE,
    estado_exoneracion.RECHAZADA,
    estado_exoneracion.REVOCADA,
  ])('no aplica para una exoneración %s', async () => {
    const prisma = prismaParaCobertura([]);
    const service = new ExoneracionesService(prisma as never);

    await expect(
      service.verificarCoberturaExoneracion(IDS.matricula, IDS.entregable, IDS.periodo),
    ).resolves.toMatchObject({ resultado: 'NO_APLICA' });
  });

  it('devuelve NO_VERIFICABLE para una autorización parcial sin fecha de evaluación', async () => {
    const service = new ExoneracionesService(
      prismaParaCobertura([
        autorizada({ fecha_inicio: new Date('2026-04-01T00:00:00.000Z') }),
      ]) as never,
    );

    await expect(
      service.verificarCoberturaExoneracion(IDS.matricula, IDS.entregable, IDS.periodo),
    ).resolves.toMatchObject({ resultado: 'NO_VERIFICABLE' });
  });

  it('rechaza contexto de matrícula y período de años distintos', async () => {
    const prisma = prismaParaCobertura([]);
    prisma.matricula.findUnique.mockResolvedValue({
      anio_escolar_id: 'anio-2027',
      seccion_grado_anio_id: 'seccion-1',
    });
    const service = new ExoneracionesService(prisma as never);

    await expect(
      service.verificarCoberturaExoneracion(IDS.matricula, IDS.entregable, IDS.periodo),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('busca por la competencia heredada y por los entregables ancestros de la hoja', async () => {
    const prisma = prismaParaCobertura([]);
    prisma.entregable.findUnique
      .mockResolvedValueOnce({
        competencia_id: null,
        entregable_padre_id: 'padre',
        periodo_academico_id: IDS.periodo,
        periodo_academico: periodo,
        asignacion_curso: {
          horario: { seccion_grado_anio_id: 'seccion-1' },
          docente_componente: { componente_curricular: { area_curricular_id: IDS.area } },
        },
      })
      .mockResolvedValueOnce({ competencia_id: 'competencia-padre', entregable_padre_id: null });
    const service = new ExoneracionesService(prisma as never);

    await service.verificarCoberturaExoneracion(IDS.matricula, IDS.entregable, IDS.periodo);

    expect(prisma.exoneracion.findMany.mock.calls[0][0].where.OR).toEqual([
      { alcance: alcance_exoneracion.AREA },
      { alcance: alcance_exoneracion.ENTREGABLE, entregable_id: { in: [IDS.entregable, 'padre'] } },
      {
        alcance: alcance_exoneracion.COMPETENCIA,
        competencia_id: { in: ['competencia-padre'] },
      },
    ]);
  });

  it('devuelve NO_APLICA cuando no existe autorización del área', async () => {
    const prisma = prismaParaCobertura([]);
    const service = new ExoneracionesService(prisma as never);

    await expect(
      service.verificarCoberturaExoneracion(IDS.matricula, IDS.entregable, IDS.periodo),
    ).resolves.toMatchObject({ resultado: 'NO_APLICA' });
  });
});

describe('ExoneracionesService.transiciones', () => {
  it('rechaza una solicitud duplicada por matrícula, alcance y fecha de inicio', async () => {
    const prisma = {
      $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(tx)),
      tx: undefined,
      matricula: {
        findUnique: vi.fn().mockResolvedValue({ id: IDS.matricula, anio_escolar_id: 'anio-2026' }),
      },
      area_curricular: { findUnique: vi.fn().mockResolvedValue({ id: IDS.area }) },
      exoneracion: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError('unique', {
            code: 'P2002',
            clientVersion: '6.19.3',
          }),
        ),
      },
    };
    const tx = {
      $executeRaw: vi.fn(),
      matricula: prisma.matricula,
      area_curricular: prisma.area_curricular,
      exoneracion: prisma.exoneracion,
    };
    prisma.$transaction.mockImplementation(async (callback: (client: typeof tx) => unknown) =>
      callback(tx),
    );
    const service = new ExoneracionesService(prisma as never);

    await expect(
      service.crearSolicitud(
        {
          matriculaId: IDS.matricula,
          areaCurricularId: IDS.area,
          alcance: alcance_exoneracion.AREA,
          fechaInicio: '2026-03-01',
        },
        'cuenta-1',
      ),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('rechaza una autorización solapada del mismo alcance', async () => {
    const tx = {
      $executeRaw: vi.fn(),
      matricula: {
        findUnique: vi.fn().mockResolvedValue({ id: IDS.matricula, anio_escolar_id: 'anio-2026' }),
      },
      area_curricular: { findUnique: vi.fn().mockResolvedValue({ id: IDS.area }) },
      exoneracion: {
        findFirst: vi.fn().mockResolvedValue({ id: IDS.exoneracion }),
        create: vi.fn(),
      },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const service = new ExoneracionesService(prisma as never);

    await expect(
      service.crearSolicitud(
        {
          matriculaId: IDS.matricula,
          areaCurricularId: IDS.area,
          alcance: alcance_exoneracion.AREA,
          fechaInicio: '2026-04-01',
          fechaFin: '2026-04-30',
        },
        'cuenta-1',
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(tx.exoneracion.create).not.toHaveBeenCalled();
  });

  it('la autorización repetida es idempotente', async () => {
    const registro = {
      id: IDS.exoneracion,
      matricula_id: IDS.matricula,
      area_curricular_id: IDS.area,
      alcance: alcance_exoneracion.AREA,
      competencia_id: null,
      entregable_id: null,
      estado: estado_exoneracion.AUTORIZADA,
      fecha_inicio: new Date('2026-03-01T00:00:00.000Z'),
      fecha_fin: new Date('2026-05-31T00:00:00.000Z'),
      motivo: null,
      solicitada_por_id: 'cuenta-1',
      autorizada_por_id: 'cuenta-2',
      fecha_autorizacion: new Date(),
      revocada_por_id: null,
      fecha_revocacion: null,
    };
    const prisma = {
      exoneracion: {
        findUnique: vi.fn().mockResolvedValue(registro),
        updateMany: vi.fn(),
      },
    };
    const service = new ExoneracionesService(prisma as never);

    await expect(service.autorizar(IDS.exoneracion, 'cuenta-3')).resolves.toMatchObject({
      estado: estado_exoneracion.AUTORIZADA,
      autorizadaPorId: 'cuenta-2',
    });
    expect(prisma.exoneracion.updateMany).not.toHaveBeenCalled();
  });
});
