/**
 * @description Pruebas de las reglas de edición del servicio de estudiantes con un repositorio falso.
 */
import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { EstudianteEntity } from '../../dominio/estudiante.entity.js';
import type { ConsultaMatriculaVigente } from '../../dominio/consulta-matricula-vigente.js';
import type { RepositorioEstudiantes } from '../../dominio/puertos/repositorio-estudiantes.js';
import { EstudiantesService } from '../estudiantes.service.js';

function estudiante(): EstudianteEntity {
  return new EstudianteEntity({
    id: 'est-1',
    codigoEstudiante: 'EST-1',
    persona: { id: 'persona-1', dni: '12345678' } as EstudianteEntity['persona'],
  });
}

function crear(existente: EstudianteEntity | null = estudiante()) {
  const repositorio = {
    listar: vi.fn().mockResolvedValue([estudiante()]),
    obtener: vi.fn().mockResolvedValue(existente),
    dniEnUso: vi.fn().mockResolvedValue(false),
    codigoEnUso: vi.fn().mockResolvedValue(false),
    apoderadoExiste: vi.fn().mockResolvedValue(true),
    guardarCambios: vi.fn().mockResolvedValue(undefined),
  };
  const matriculas = {
    deEstudiantes: vi.fn().mockResolvedValue({ hayAnioActivo: true, vigentes: new Set(['est-1']) }),
  };
  return {
    servicio: new EstudiantesService(
      repositorio as unknown as RepositorioEstudiantes,
      matriculas as unknown as ConsultaMatriculaVigente,
    ),
    repositorio,
    matriculas,
  };
}

describe('EstudiantesService: consulta', () => {
  it('findAll delega el filtro en el repositorio y calcula el estado con una sola consulta', async () => {
    const { servicio, repositorio, matriculas } = crear();

    const [uno] = await servicio.findAll({ buscar: 'rojas' });

    expect(repositorio.listar).toHaveBeenCalledWith({ buscar: 'rojas' });
    expect(matriculas.deEstudiantes).toHaveBeenCalledTimes(1);
    expect(uno.estado).toBe('ACTIVO');
  });

  it('findOne rechaza con 404 si no existe', async () => {
    await expect(crear(null).servicio.findOne('x')).rejects.toThrow(
      new NotFoundException("Estudiante con ID 'x' no encontrado"),
    );
  });
});

describe('EstudiantesService.update', () => {
  it('rechaza con conflicto un código nuevo que ya tiene otro estudiante', async () => {
    const { servicio, repositorio } = crear();
    repositorio.codigoEnUso.mockResolvedValue(true);

    await expect(servicio.update('est-1', { codigoEstudiante: 'EST-9' })).rejects.toThrow(
      new ConflictException("Ya existe un estudiante registrado con el código 'EST-9'"),
    );
    expect(repositorio.guardarCambios).not.toHaveBeenCalled();
  });

  it('rechaza con conflicto un DNI nuevo que ya tiene otra persona', async () => {
    const { servicio, repositorio } = crear();
    repositorio.dniEnUso.mockResolvedValue(true);

    await expect(servicio.update('est-1', { dni: '99999999' })).rejects.toThrow(
      new ConflictException("Ya existe una persona registrada con el DNI '99999999'"),
    );
  });

  it('no consulta el código ni el DNI si no cambian', async () => {
    const { servicio, repositorio } = crear();

    await servicio.update('est-1', { codigoEstudiante: 'EST-1', dni: '12345678' });

    expect(repositorio.codigoEnUso).not.toHaveBeenCalled();
    expect(repositorio.dniEnUso).not.toHaveBeenCalled();
  });

  it('rechaza con 404 un apoderado a vincular que no existe', async () => {
    const { servicio, repositorio } = crear();
    repositorio.apoderadoExiste.mockResolvedValue(false);

    await expect(servicio.update('est-1', { apoderadoId: 'a9' })).rejects.toThrow(
      new NotFoundException("El apoderado con ID 'a9' no existe"),
    );
  });

  it('escribe los datos normalizados, el código recortado y el vínculo', async () => {
    const { servicio, repositorio } = crear();

    await servicio.update('est-1', {
      nombres: ' Lu ',
      codigoEstudiante: ' EST-7 ',
      apoderadoId: 'a1',
      parentesco: 'MADRE',
      esPrincipal: false,
    });

    expect(repositorio.guardarCambios).toHaveBeenCalledWith(
      'est-1',
      'persona-1',
      { nombres: 'Lu' },
      'EST-7',
      { apoderadoId: 'a1', parentesco: 'MADRE', esPrincipal: false },
    );
  });

  it('devuelve el estudiante ya actualizado', async () => {
    const { servicio, repositorio } = crear();

    await servicio.update('est-1', { nombres: 'Lu' });

    expect(repositorio.obtener).toHaveBeenCalledTimes(2);
  });
});
