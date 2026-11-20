import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { ComponentesCurricularesService } from './componentes-curriculares.service.js';

const ANIO_ID = '55555555-5555-4555-8555-555555555555';
const COMPONENTE_ID = '44444444-4444-4444-8444-444444444444';
const componente = {
  id: COMPONENTE_ID,
  area_curricular_id: null,
  nombre: 'Robótica',
  codigo: 'ROB-01',
  horas_semanas: 4,
  descripcion: null,
  anio_inicio: 2026,
  anio_fin: null,
  fecha_eliminacion: null,
  area_curricular: null,
  componente_grado: [],
};

function crearServicio() {
  const prisma = {
    anio_escolar: {
      findUnique: vi.fn().mockResolvedValue({ id: ANIO_ID, anio: 2026, activo: 'POR_ABRIR' }),
    },
    area_curricular: {
      findFirst: vi.fn().mockResolvedValue({ id: '33333333-3333-4333-8333-333333333333' }),
    },
    grado: {
      findMany: vi.fn().mockResolvedValue([{ id: 'g1' }]),
    },
    componente_curricular: {
      create: vi.fn().mockResolvedValue({ id: COMPONENTE_ID }),
      update: vi.fn().mockResolvedValue(componente),
      findFirst: vi.fn().mockResolvedValue(componente),
      findUnique: vi.fn().mockResolvedValue(componente),
      findMany: vi.fn().mockResolvedValue([]),
      delete: vi.fn(),
    },
    $transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({
        componente_curricular: { create: vi.fn().mockResolvedValue({ id: COMPONENTE_ID }) },
        componente_grado: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
      }),
    ),
  };
  return {
    servicio: new ComponentesCurricularesService(prisma as unknown as PrismaService),
    prisma,
  };
}

describe('ComponentesCurricularesService ciclo por año', () => {
  it('crea con el año de la configuración seleccionada', async () => {
    const { servicio, prisma } = crearServicio();
    await servicio.create({
      nombre: 'Robótica',
      codigo: 'rob-01',
      horasSemanas: 4,
      gradoIds: ['g1'],
      anioEscolarId: ANIO_ID,
    });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it('rechaza códigos ya reservados, incluso si pertenecen a un eliminado lógico', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.componente_curricular.findMany.mockResolvedValueOnce([{ id: COMPONENTE_ID }]);
    await expect(
      servicio.create({
        nombre: 'Otro',
        codigo: 'ROB-01',
        horasSemanas: 4,
        gradoIds: ['g1'],
        anioEscolarId: ANIO_ID,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.componente_curricular.create).not.toHaveBeenCalled();
  });

  it('impide modificar un año cerrado', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.anio_escolar.findUnique.mockResolvedValueOnce({
      id: ANIO_ID,
      anio: 2025,
      activo: 'CERRADO',
    });
    await expect(
      servicio.create({
        nombre: 'Robótica',
        codigo: 'ROB',
        horasSemanas: 1,
        gradoIds: ['g1'],
        anioEscolarId: ANIO_ID,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('hace eliminación lógica y fija el año de fin', async () => {
    const { servicio, prisma } = crearServicio();
    await servicio.remove(COMPONENTE_ID, ANIO_ID);
    expect(prisma.componente_curricular.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: COMPONENTE_ID },
        data: expect.objectContaining({ anio_fin: 2026, fecha_eliminacion: expect.any(Date) }),
      }),
    );
    expect(prisma.componente_curricular.delete).not.toHaveBeenCalled();
  });

  it('incluye cursos según vigencia histórica y devuelve todos los códigos reservados', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.anio_escolar.findUnique.mockResolvedValueOnce({
      id: ANIO_ID,
      anio: 2025,
      activo: 'CERRADO',
    });
    prisma.componente_curricular.findMany
      .mockResolvedValueOnce([componente])
      .mockResolvedValueOnce([{ codigo: 'ROB-01' }]);
    const catalogo = await servicio.catalogo(ANIO_ID);
    expect(prisma.componente_curricular.findMany.mock.calls[0][0]).toMatchObject({
      where: { anio_inicio: { lte: 2025 }, OR: [{ anio_fin: null }, { anio_fin: { gte: 2025 } }] },
    });
    expect(catalogo.codigosReservados).toEqual(['ROB-01']);
  });

  it('rechaza una actualización que no corresponde a un curso vigente', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.componente_curricular.findFirst.mockResolvedValueOnce(null);
    await expect(
      servicio.update(COMPONENTE_ID, { nombre: 'X', anioEscolarId: ANIO_ID }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
