import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { ComponentesCurricularesService } from './componentes-curriculares.service.js';

const AREA_ID = '33333333-3333-4333-8333-333333333333';
const COMPONENTE_ID = '44444444-4444-4444-8444-444444444444';

function registroComponente(extra: Record<string, unknown> = {}) {
  return {
    id: COMPONENTE_ID,
    area_curricular_id: null,
    nombre: 'Robótica',
    codigo: 'ROB-01',
    horas_semanas: 4,
    descripcion: null,
    area_curricular: null,
    componente_grado: [],
    ...extra,
  };
}

function crearServicio(opciones: { areaExiste?: boolean } = {}) {
  const prisma = {
    area_curricular: {
      findFirst: vi.fn().mockResolvedValue(opciones.areaExiste === false ? null : { id: AREA_ID }),
    },
    componente_curricular: {
      create: vi.fn().mockResolvedValue({ id: COMPONENTE_ID }),
      update: vi.fn().mockResolvedValue({ id: COMPONENTE_ID }),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(registroComponente()),
      findMany: vi.fn().mockResolvedValue([registroComponente()]),
      delete: vi.fn().mockResolvedValue({}),
    },
    docente_componente: { count: vi.fn().mockResolvedValue(0) },
    asignacion_curso: { count: vi.fn().mockResolvedValue(0) },
    $transaction: vi.fn(),
  };
  return { servicio: new ComponentesCurricularesService(prisma as unknown as PrismaService), prisma };
}

describe('ComponentesCurricularesService.create (AC-H22)', () => {
  it('registra un componente con horas semanales, sin requerir grados ni área', async () => {
    const { servicio, prisma } = crearServicio();

    const resultado = await servicio.create({
      nombre: '  Robótica ',
      codigo: ' rob-01 ',
      horasSemanas: 4,
    });

    expect(prisma.componente_curricular.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        nombre: 'Robótica',
        codigo: 'ROB-01',
        area_curricular_id: null,
        horas_semanas: 4,
      }),
      select: { id: true },
    });
    expect(prisma.componente_curricular.findFirst).not.toHaveBeenCalled();
    expect(resultado.grados).toEqual([]);
  });

  it('valida que el área exista cuando se envía', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.create({ nombre: 'Física', codigo: 'FIS', areaCurricularId: AREA_ID, horasSemanas: 3 });

    expect(prisma.area_curricular.findFirst).toHaveBeenCalled();
  });

  it('no busca área si el componente no se asocia a ninguna (Tutoría)', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.create({ nombre: 'Tutoría', codigo: 'TUT', horasSemanas: 1 });

    expect(prisma.area_curricular.findFirst).not.toHaveBeenCalled();
  });

  it('rechaza un área curricular inexistente', async () => {
    const { servicio } = crearServicio({ areaExiste: false });

    await expect(
      servicio.create({ nombre: 'Física', codigo: 'FIS', areaCurricularId: AREA_ID, horasSemanas: 3 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza horas semanales ausentes, fraccionarias o menores a uno', async () => {
    const { servicio, prisma } = crearServicio();

    await expect(servicio.create({ nombre: 'Robótica', codigo: 'ROB', horasSemanas: undefined as never }))
      .rejects.toThrow(/horas semanales son obligatorias/);
    await expect(servicio.create({ nombre: 'Robótica', codigo: 'ROB', horasSemanas: 1.5 }))
      .rejects.toThrow(/número entero mayor a 0/);
    await expect(servicio.create({ nombre: 'Robótica', codigo: 'ROB', horasSemanas: 0 }))
      .rejects.toThrow(/número entero mayor a 0/);
    expect(prisma.componente_curricular.create).not.toHaveBeenCalled();
  });

  it('traduce el conflicto de código de la restricción única de BD (409)', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.componente_curricular.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Código duplicado', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      servicio.create({ nombre: 'Robótica', codigo: 'ROB-01', horasSemanas: 4 }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.componente_curricular.findFirst).not.toHaveBeenCalled();
  });
});

describe('ComponentesCurricularesService.update', () => {
  it('actualiza horas semanales y puede quitar el área enviando null', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.update(COMPONENTE_ID, { horasSemanas: 5, areaCurricularId: null });

    expect(prisma.componente_curricular.update).toHaveBeenCalledWith({
      where: { id: COMPONENTE_ID },
      data: { area_curricular_id: null, horas_semanas: 5 },
    });
  });

  it('actualiza solo los campos enviados', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.update(COMPONENTE_ID, { nombre: 'Robótica 2' });

    expect(prisma.componente_curricular.update).toHaveBeenCalledWith({
      where: { id: COMPONENTE_ID },
      data: { nombre: 'Robótica 2' },
    });
  });

  it('responde 404 si el componente no existe', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.componente_curricular.findUnique.mockResolvedValueOnce(null);

    await expect(servicio.update(COMPONENTE_ID, { nombre: 'X' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ComponentesCurricularesService.remove', () => {
  it('no elimina un componente con docentes asignados', async () => {
    const { servicio, prisma } = crearServicio();
    prisma.docente_componente.count.mockResolvedValue(1);

    await expect(servicio.remove(COMPONENTE_ID)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.componente_curricular.delete).not.toHaveBeenCalled();
  });

  it('elimina el componente (sus grados se eliminan en cascada)', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.remove(COMPONENTE_ID);

    expect(prisma.componente_curricular.delete).toHaveBeenCalledWith({ where: { id: COMPONENTE_ID } });
  });
});
