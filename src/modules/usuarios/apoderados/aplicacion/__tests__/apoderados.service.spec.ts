/**
 * @description Pruebas de las reglas del servicio de apoderados con un repositorio falso: qué se rechaza y qué se escribe.
 */
import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ApoderadoEntity } from '../../dominio/apoderado.entity.js';
import type { RepositorioApoderados } from '../../dominio/puertos/repositorio-apoderados.js';
import { ApoderadosService } from '../apoderados.service.js';

function apoderado(dni = '11223344'): ApoderadoEntity {
  return new ApoderadoEntity({
    id: 'apo-1',
    persona: { id: 'persona-1', dni } as ApoderadoEntity['persona'],
  });
}

function crear(existente: ApoderadoEntity | null = apoderado()) {
  const repositorio = {
    listar: vi.fn().mockResolvedValue([apoderado()]),
    obtener: vi.fn().mockResolvedValue(existente),
    dniEnUso: vi.fn().mockResolvedValue(false),
    estudianteVigenteExiste: vi.fn().mockResolvedValue(true),
    guardarCambios: vi.fn().mockResolvedValue(undefined),
  };
  return {
    servicio: new ApoderadosService(repositorio as unknown as RepositorioApoderados),
    repositorio,
  };
}

describe('ApoderadosService', () => {
  it('findAll delega el filtro en el repositorio', async () => {
    const { servicio, repositorio } = crear();

    await servicio.findAll({ buscar: 'ramos' });

    expect(repositorio.listar).toHaveBeenCalledWith({ buscar: 'ramos' });
  });

  it('findOne devuelve el apoderado y rechaza con 404 si no existe', async () => {
    expect((await crear().servicio.findOne('apo-1')).id).toBe('apo-1');
    await expect(crear(null).servicio.findOne('x')).rejects.toThrow(
      new NotFoundException("Apoderado con ID 'x' no encontrado"),
    );
  });

  it('update rechaza con conflicto un DNI nuevo que ya tiene otra persona', async () => {
    const { servicio, repositorio } = crear();
    repositorio.dniEnUso.mockResolvedValue(true);

    await expect(servicio.update('apo-1', { dni: '99999999' })).rejects.toThrow(
      new ConflictException("Ya existe una persona registrada con el DNI '99999999'"),
    );
    expect(repositorio.guardarCambios).not.toHaveBeenCalled();
  });

  it('update no consulta el DNI si no cambia', async () => {
    const { servicio, repositorio } = crear();

    await servicio.update('apo-1', { dni: '11223344', nombres: ' Rob ' });

    expect(repositorio.dniEnUso).not.toHaveBeenCalled();
    expect(repositorio.guardarCambios).toHaveBeenCalledWith(
      'apo-1',
      'persona-1',
      { dni: '11223344', nombres: 'Rob' },
      undefined,
    );
  });

  it('update rechaza con 404 un estudiante a vincular que no existe', async () => {
    const { servicio, repositorio } = crear();
    repositorio.estudianteVigenteExiste.mockResolvedValue(false);

    await expect(servicio.update('apo-1', { estudianteId: 'e9' })).rejects.toThrow(
      new NotFoundException("El estudiante con ID 'e9' no existe"),
    );
    expect(repositorio.guardarCambios).not.toHaveBeenCalled();
  });

  it('update escribe el vínculo con el parentesco y el principal enviados', async () => {
    const { servicio, repositorio } = crear();

    await servicio.update('apo-1', { estudianteId: 'e1', parentesco: 'MADRE', esPrincipal: false });

    expect(repositorio.guardarCambios).toHaveBeenCalledWith(
      'apo-1',
      'persona-1',
      {},
      { estudianteId: 'e1', parentesco: 'MADRE', esPrincipal: false },
    );
  });

  it('update devuelve el apoderado ya actualizado', async () => {
    const { servicio, repositorio } = crear();

    await servicio.update('apo-1', { nombres: 'Rob' });

    expect(repositorio.obtener).toHaveBeenCalledTimes(2);
  });
});
