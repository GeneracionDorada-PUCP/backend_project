/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { RequestMethod } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import { VinculosBusquedaController } from '../vinculos-busqueda.controller.js';

function metodo(nombre: 'apoderados' | 'estudiantes'): object {
  return Object.getOwnPropertyDescriptor(VinculosBusquedaController.prototype, nombre)!
    .value as object;
}

describe('VinculosBusquedaController', () => {
  it('CA-32: exige sesión y deja pasar solo al rol Administrador', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, VinculosBusquedaController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, metodo('apoderados'))).toEqual([Rol.ADMINISTRADOR]);
    expect(Reflect.getMetadata(ROLES_KEY, metodo('estudiantes'))).toEqual([Rol.ADMINISTRADOR]);
  });

  it('CA-32: responde a GET usuarios/apoderados/buscar y usuarios/estudiantes/buscar', () => {
    expect(Reflect.getMetadata(PATH_METADATA, VinculosBusquedaController)).toBe('usuarios');
    expect(Reflect.getMetadata(PATH_METADATA, metodo('apoderados'))).toBe('apoderados/buscar');
    expect(Reflect.getMetadata(PATH_METADATA, metodo('estudiantes'))).toBe('estudiantes/buscar');
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('apoderados'))).toBe(RequestMethod.GET);
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('estudiantes'))).toBe(RequestMethod.GET);
  });

  it('CA-32: delega en el servicio con el criterio q', async () => {
    const servicio = {
      apoderados: vi.fn().mockResolvedValue([{ apoderadoId: 'a1' }]),
      estudiantes: vi.fn().mockResolvedValue([{ estudianteId: 'e1' }]),
    };
    const controlador = new VinculosBusquedaController(servicio as never);

    expect(await controlador.apoderados('Quispe')).toEqual([{ apoderadoId: 'a1' }]);
    expect(await controlador.estudiantes('7123')).toEqual([{ estudianteId: 'e1' }]);
    expect(servicio.apoderados).toHaveBeenCalledWith('Quispe');
    expect(servicio.estudiantes).toHaveBeenCalledWith('7123');
  });
});
