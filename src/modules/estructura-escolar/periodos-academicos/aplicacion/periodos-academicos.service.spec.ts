import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { PeriodosAcademicosService } from './periodos-academicos.service.js';

const ANIO_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ANIO = {
  id: ANIO_ID,
  anio: 2027,
  activo: 'POR_ABRIR',
  num_periodos: 'BIMESTRE',
  fecha_inicio: new Date('2027-03-01T00:00:00.000Z'),
  fecha_fin: new Date('2027-12-20T00:00:00.000Z'),
};

function crearServicio() {
  const tx = {
    periodo_academico: {
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: `periodo-${data.orden}`,
        anio_escolar_id: ANIO_ID,
        anio_escolar: ANIO,
        fecha_cierre: null,
        estado: 'CERRADO',
        ...data,
      })),
      update: vi.fn(),
    },
  };
  const prisma = {
    anio_escolar: { findUnique: vi.fn().mockResolvedValue(ANIO) },
    $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  return { service: new PeriodosAcademicosService(prisma as unknown as PrismaService), prisma, tx };
}

const cuatroBimestres = [
  { orden: 1, fechaInicio: '2027-03-08', fechaFin: '2027-05-14' },
  { orden: 2, fechaInicio: '2027-05-17', fechaFin: '2027-07-23' },
  { orden: 3, fechaInicio: '2027-08-09', fechaFin: '2027-10-15' },
  { orden: 4, fechaInicio: '2027-10-18', fechaFin: '2027-12-17' },
];

describe('PeriodosAcademicosService.configurar', () => {
  it('guarda los cuatro bimestres y acepta semanas de descanso entre ellos', async () => {
    const { service, tx } = crearServicio();
    const guardados = await service.configurar(ANIO_ID, cuatroBimestres);
    expect(guardados).toHaveLength(4);
    expect(tx.periodo_academico.create).toHaveBeenCalledTimes(4);
    expect(tx.periodo_academico.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ fecha_cierre: new Date('2027-05-15T04:59:59.000Z') }),
      }),
    );
    expect(tx.periodo_academico.updateMany).toHaveBeenCalled();
  });

  it('rechaza una cantidad distinta a la modalidad del año', async () => {
    const { service, prisma } = crearServicio();
    await expect(service.configurar(ANIO_ID, cuatroBimestres.slice(0, 3))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rechaza periodos superpuestos', async () => {
    const { service, prisma } = crearServicio();
    const superpuestos = cuatroBimestres.map((periodo) => ({ ...periodo }));
    superpuestos[1]!.fechaInicio = '2027-05-14';
    await expect(service.configurar(ANIO_ID, superpuestos)).rejects.toThrow(
      /no pueden superponerse/,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('PeriodosAcademicosService.update', () => {
  it('rechaza reabrir un periodo CERRADO por la ruta administrativa', async () => {
    const prisma = {
      periodo_academico: {
        findUnique: vi.fn().mockResolvedValue({ estado: 'CERRADO' }),
      },
    };
    const service = new PeriodosAcademicosService(prisma as unknown as PrismaService);

    await expect(service.update('periodo-cerrado', { estado: 'ABIERTO' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
