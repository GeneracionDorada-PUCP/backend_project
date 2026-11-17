/**
 * @description Pruebas del listado de docentes frente a los dados de baja por la gestión de roles:
 * el listado los oculta, la consulta por id los sigue devolviendo para el historial y la edición
 * los rechaza para que no vuelvan a quedar activos sin el rol Docente.
 */
import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { LoggerService } from '../../../../../common/logger/logger.service.js';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import { DocentesService } from '../docentes.service.js';
import { crearServiciosDocentes } from './servicios-docentes.js';

function docentePrisma(fechaEliminacion: Date | null): object {
  return {
    id: 'docente-1',
    codigo_docente: 'DOC-2026-001',
    fecha_ingreso: new Date('2026-03-01'),
    activo: fechaEliminacion === null,
    fecha_eliminacion: fechaEliminacion,
    persona: {
      id: 'persona-1',
      nombres: 'Juan',
      apellido_paterno: 'Perez',
      apellido_materno: 'Lopez',
      dni: '12345678',
      cuenta_usuario: null,
    },
    docente_componente: [],
  };
}

function crearServicio(registro: object) {
  const tx = {
    persona: { update: vi.fn().mockResolvedValue({}) },
    docente: { update: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    docente: {
      findMany: vi.fn().mockResolvedValue([registro]),
      findUnique: vi.fn().mockResolvedValue(registro),
    },
    $transaction: vi.fn().mockImplementation(async (cb: (cliente: unknown) => unknown) => cb(tx)),
    tx,
  };
  const servicio = crearServiciosDocentes(prisma, {
    warn: vi.fn(),
    log: vi.fn(),
  } as unknown as LoggerService).servicio;
  return { servicio, prisma };
}

describe('DocentesService: docentes dados de baja', () => {
  it('CA-19: el listado pide solo docentes sin fecha_eliminacion', async () => {
    const { servicio, prisma } = crearServicio(docentePrisma(null));

    await servicio.findAll();

    expect(prisma.docente.findMany.mock.calls[0][0].where).toEqual({ fecha_eliminacion: null });
  });

  it('CA-19: el listado conserva el filtro por estado activo junto con el de baja', async () => {
    const { servicio, prisma } = crearServicio(docentePrisma(null));

    await servicio.findAll({ activo: false });

    expect(prisma.docente.findMany.mock.calls[0][0].where).toEqual({
      activo: false,
      fecha_eliminacion: null,
    });
  });

  it('CA-19: la consulta por id sigue devolviendo a un docente dado de baja, para el historial', async () => {
    const { servicio, prisma } = crearServicio(docentePrisma(new Date('2026-11-01')));

    const docente = await servicio.findOne('docente-1');

    expect(docente.id).toBe('docente-1');
    expect(prisma.docente.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'docente-1' } }),
    );
  });

  it('CA-19: editar a un docente dado de baja responde 409 y no escribe nada', async () => {
    const { servicio, prisma } = crearServicio(docentePrisma(new Date('2026-11-01')));

    const promesa = servicio.update('docente-1', { activo: true });

    await expect(promesa).rejects.toBeInstanceOf(ConflictException);
    await expect(promesa).rejects.toThrow(
      'Este docente fue dado de baja. Reactívelo dándole el rol Docente desde la gestión de roles.',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.tx.docente.update).not.toHaveBeenCalled();
  });

  it('CA-19: editar a un docente vigente sigue escribiendo los cambios', async () => {
    const { servicio, prisma } = crearServicio(docentePrisma(null));

    await servicio.update('docente-1', { activo: false });

    expect(prisma.tx.docente.update).toHaveBeenCalledWith({
      where: { id: 'docente-1' },
      data: { activo: false },
    });
  });
});
