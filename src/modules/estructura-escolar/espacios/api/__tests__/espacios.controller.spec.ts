/* oxlint-disable typescript/unbound-method -- se lee la metadata de roles de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import type { EspaciosService } from '../../aplicacion/espacios.service.js';
import { EspaciosController } from '../espacios.controller.js';

const ESPACIO = { id: 'e1' };

function crear() {
  const servicio = {
    listar: vi.fn().mockResolvedValue([ESPACIO]),
    obtener: vi.fn().mockResolvedValue(ESPACIO),
    crear: vi.fn().mockResolvedValue(ESPACIO),
    modificar: vi.fn().mockResolvedValue(ESPACIO),
    desactivar: vi.fn().mockResolvedValue(ESPACIO),
    reactivar: vi.fn().mockResolvedValue(ESPACIO),
  };
  return { servicio, controlador: new EspaciosController(servicio as unknown as EspaciosService) };
}

describe('EspaciosController', () => {
  it('autoriza solo al Director', () => {
    expect(new Reflector().get<string[]>(ROLES_KEY, EspaciosController)).toEqual([Rol.DIRECTOR]);
  });

  it('cada ruta llama a su caso de uso', async () => {
    const { servicio, controlador } = crear();

    await controlador.listar({ activo: true });
    await controlador.obtener('e1');
    await controlador.crear({ nombre: 'Auditorio', tipo: 'AUDITORIO', capacidad: 150 });
    await controlador.modificar('e1', { capacidad: 30 });
    await controlador.desactivar('e1');
    await controlador.reactivar('e1');

    expect(servicio.listar).toHaveBeenCalledWith({ activo: true });
    expect(servicio.obtener).toHaveBeenCalledWith('e1');
    expect(servicio.crear).toHaveBeenCalledWith({
      nombre: 'Auditorio',
      tipo: 'AUDITORIO',
      capacidad: 150,
    });
    expect(servicio.modificar).toHaveBeenCalledWith('e1', { capacidad: 30 });
    expect(servicio.desactivar).toHaveBeenCalledWith('e1');
    expect(servicio.reactivar).toHaveBeenCalledWith('e1');
  });

  it('las respuestas conservan los campos del espacio', async () => {
    const espacio = {
      id: 'e1',
      nombre: 'Sala',
      tipo: 'AULA',
      descripcion: null,
      capacidad: 5,
      activo: true,
      fechaCreacion: new Date(),
      fechaModificacion: new Date(),
    };
    const { servicio, controlador } = crear();
    servicio.obtener.mockResolvedValue(espacio);

    expect(await controlador.obtener('e1')).toEqual(espacio);
  });
});
