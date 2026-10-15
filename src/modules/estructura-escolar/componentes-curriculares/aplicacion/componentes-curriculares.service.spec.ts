import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { ComponentesCurricularesService } from './componentes-curriculares.service.js';

const GRADO_1 = '11111111-1111-4111-8111-111111111111';
const GRADO_2 = '22222222-2222-4222-8222-222222222222';
const AREA_ID = '33333333-3333-4333-8333-333333333333';
const COMPONENTE_ID = '44444444-4444-4444-8444-444444444444';

function registroComponente(extra: Record<string, unknown> = {}) {
  return {
    id: COMPONENTE_ID,
    area_curricular_id: null,
    nombre: 'Robótica',
    codigo: 'ROB-01',
    horas_semanas: null,
    descripcion: null,
    area_curricular: null,
    componente_grado: [
      { componente_curricular_id: COMPONENTE_ID, grado_id: GRADO_1, grado: { id: GRADO_1, nombre: '1.° Sec.' } },
      { componente_curricular_id: COMPONENTE_ID, grado_id: GRADO_2, grado: { id: GRADO_2, nombre: '2.° Sec.' } },
    ],
    ...extra,
  };
}

function crearServicio(opciones: { gradosEncontrados?: string[]; areaExiste?: boolean; codigoOcupado?: boolean } = {}) {
  const tx = {
    componente_curricular: {
      create: vi.fn().mockResolvedValue({ id: COMPONENTE_ID }),
      update: vi.fn().mockResolvedValue({ id: COMPONENTE_ID }),
    },
    componente_grado: {
      createMany: vi.fn().mockResolvedValue({ count: 2 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const prisma = {
    area_curricular: {
      findFirst: vi.fn().mockResolvedValue(opciones.areaExiste === false ? null : { id: AREA_ID }),
    },
    grado: {
      // Devuelve solo los grados pedidos que existen y están vigentes
      findMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in
          .filter((id) => (opciones.gradosEncontrados ?? [GRADO_1, GRADO_2]).includes(id))
          .map((id) => ({ id })),
      ),
    },
    componente_curricular: {
      findFirst: vi.fn().mockResolvedValue(opciones.codigoOcupado ? { id: 'otro' } : null),
      findUnique: vi.fn().mockResolvedValue(registroComponente()),
      findMany: vi.fn().mockResolvedValue([registroComponente()]),
      delete: vi.fn().mockResolvedValue({}),
    },
    docente_componente: { count: vi.fn().mockResolvedValue(0) },
    asignacion_curso: { count: vi.fn().mockResolvedValue(0) },
    $transaction: vi.fn(async (callback: (cliente: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  return { servicio: new ComponentesCurricularesService(prisma as unknown as PrismaService), prisma, tx };
}

describe('ComponentesCurricularesService.create (AC-H22)', () => {
  it('registra un componente sin área curricular y lo asigna a sus grados', async () => {
    const { servicio, tx } = crearServicio();

    const resultado = await servicio.create({
      nombre: '  Robótica ',
      codigo: ' rob-01 ',
      gradoIds: [GRADO_1, GRADO_2],
    });

    expect(tx.componente_curricular.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        nombre: 'Robótica',
        codigo: 'ROB-01',
        area_curricular_id: null,
        horas_semanas: null,
      }),
    });
    expect(tx.componente_grado.createMany).toHaveBeenCalledWith({
      data: [
        { componente_curricular_id: COMPONENTE_ID, grado_id: GRADO_1 },
        { componente_curricular_id: COMPONENTE_ID, grado_id: GRADO_2 },
      ],
    });
    expect(resultado.grados.map((grado) => grado.nombre)).toEqual(['1.° Sec.', '2.° Sec.']);
  });

  it('valida que el área exista cuando se envía', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.create({ nombre: 'Física', codigo: 'FIS', gradoIds: [GRADO_1], areaCurricularId: AREA_ID });

    expect(prisma.area_curricular.findFirst).toHaveBeenCalled();
  });

  it('no busca área si el componente no se asocia a ninguna (Tutoría)', async () => {
    const { servicio, prisma } = crearServicio();

    await servicio.create({ nombre: 'Tutoría', codigo: 'TUT', gradoIds: [GRADO_1] });

    expect(prisma.area_curricular.findFirst).not.toHaveBeenCalled();
  });

  it('rechaza un área curricular inexistente', async () => {
    const { servicio } = crearServicio({ areaExiste: false });

    await expect(
      servicio.create({ nombre: 'Física', codigo: 'FIS', gradoIds: [GRADO_1], areaCurricularId: AREA_ID }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza grados que no existen o no están vigentes', async () => {
    const { servicio, prisma } = crearServicio({ gradosEncontrados: [GRADO_1] });

    await expect(
      servicio.create({ nombre: 'Robótica', codigo: 'ROB', gradoIds: [GRADO_1, GRADO_2] }),
    ).rejects.toThrow(/no existen o no están vigentes/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rechaza un código interno ya usado (409)', async () => {
    const { servicio, prisma } = crearServicio({ codigoOcupado: true });

    await expect(
      servicio.create({ nombre: 'Robótica', codigo: 'ROB-01', gradoIds: [GRADO_1] }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('ComponentesCurricularesService.update', () => {
  it('reemplaza los grados y puede quitar el área enviando null', async () => {
    const { servicio, tx } = crearServicio();

    await servicio.update(COMPONENTE_ID, { gradoIds: [GRADO_1], areaCurricularId: null });

    expect(tx.componente_curricular.update).toHaveBeenCalledWith({
      where: { id: COMPONENTE_ID },
      data: { area_curricular_id: null },
    });
    expect(tx.componente_grado.deleteMany).toHaveBeenCalledWith({
      where: { componente_curricular_id: COMPONENTE_ID, grado_id: { notIn: [GRADO_1] } },
    });
  });

  it('no toca el área ni los grados si no se envían', async () => {
    const { servicio, tx } = crearServicio();

    await servicio.update(COMPONENTE_ID, { nombre: 'Robótica 2' });

    expect(tx.componente_curricular.update).toHaveBeenCalledWith({
      where: { id: COMPONENTE_ID },
      data: { nombre: 'Robótica 2' },
    });
    expect(tx.componente_grado.deleteMany).not.toHaveBeenCalled();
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
