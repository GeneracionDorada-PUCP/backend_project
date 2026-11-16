/**
 * @description Al crear, modificar o borrar una institución, el nombre guardado en memoria se descarta
 * para que el Home y los correos muestren de inmediato el valor nuevo; si la operación falla, no.
 */
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { InstitucionesService } from '../instituciones.service.js';

const REGISTRO = {
  id: 'i1',
  nombre: 'Colegio San Martín',
  codigo_modular: '0123456',
  direccion: null,
  telefono: null,
  correo: null,
};

const DATOS = { nombre: 'Colegio San Martín', codigoModular: '0123456' };

function errorDeUnicidad(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'prueba',
  });
}

function crear(institucion: Record<string, unknown>, anioEscolar: Record<string, unknown> = {}) {
  const invalidar = vi.fn();
  const prisma = { institucion, anio_escolar: anioEscolar };
  const servicio = new InstitucionesService(prisma as never, { invalidar } as never);
  return { servicio, invalidar };
}

describe('InstitucionesService: invalida el nombre en memoria', () => {
  it('al crear una institución', async () => {
    const { servicio, invalidar } = crear({ create: vi.fn().mockResolvedValue(REGISTRO) });

    await servicio.create(DATOS);

    expect(invalidar).toHaveBeenCalledTimes(1);
  });

  it('no invalida si crear falla por un código modular repetido', async () => {
    const { servicio, invalidar } = crear({ create: vi.fn().mockRejectedValue(errorDeUnicidad()) });

    await expect(servicio.create(DATOS)).rejects.toThrow(ConflictException);

    expect(invalidar).not.toHaveBeenCalled();
  });

  it('al modificar una institución', async () => {
    const { servicio, invalidar } = crear({
      findUnique: vi.fn().mockResolvedValue(REGISTRO),
      update: vi.fn().mockResolvedValue({ ...REGISTRO, nombre: 'Colegio Santa Rosa' }),
    });

    await servicio.update('i1', { nombre: 'Colegio Santa Rosa' });

    expect(invalidar).toHaveBeenCalledTimes(1);
  });

  it('no invalida si la institución a modificar no existe', async () => {
    const { servicio, invalidar } = crear({ findUnique: vi.fn().mockResolvedValue(null) });

    await expect(servicio.update('i1', { nombre: 'Otro' })).rejects.toThrow(NotFoundException);

    expect(invalidar).not.toHaveBeenCalled();
  });

  it('al borrar una institución', async () => {
    const { servicio, invalidar } = crear(
      {
        findUnique: vi.fn().mockResolvedValue(REGISTRO),
        delete: vi.fn().mockResolvedValue(REGISTRO),
      },
      { findFirst: vi.fn().mockResolvedValue(null) },
    );

    await servicio.remove('i1');

    expect(invalidar).toHaveBeenCalledTimes(1);
  });

  it('no invalida si borrar falla por años escolares dependientes', async () => {
    const { servicio, invalidar } = crear(
      { findUnique: vi.fn().mockResolvedValue(REGISTRO) },
      { findFirst: vi.fn().mockResolvedValue({ id: 'a1' }) },
    );

    await expect(servicio.remove('i1')).rejects.toThrow(ConflictException);

    expect(invalidar).not.toHaveBeenCalled();
  });
});
