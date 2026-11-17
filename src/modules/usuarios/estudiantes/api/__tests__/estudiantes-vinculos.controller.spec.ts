/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { RequestMethod } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import { EstudiantesModule } from '../../estudiantes.module.js';
import { ReemplazarApoderadosDto } from '../../../vinculos/api/dto/reemplazar-vinculos.dto.js';
import { EstudiantesController } from '../estudiantes.controller.js';
import { EstudiantesVinculosController } from '../estudiantes-vinculos.controller.js';

type Metodo = 'buscar' | 'apoderadosDeEstudiante' | 'reemplazarApoderados';

const metodo = (nombre: Metodo): object =>
  Object.getOwnPropertyDescriptor(EstudiantesVinculosController.prototype, nombre)!.value as object;

const ID = '3f1c2b5e-8a4d-4e6f-9b1a-2c7d8e9f0a1b';

describe('EstudiantesVinculosController (metadatos)', () => {
  it('CA-32 y V1: exige sesión y deja pasar solo al Administrador en sus tres rutas', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, EstudiantesVinculosController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    for (const nombre of ['buscar', 'apoderadosDeEstudiante', 'reemplazarApoderados'] as const) {
      expect(Reflect.getMetadata(ROLES_KEY, metodo(nombre))).toEqual([Rol.ADMINISTRADOR]);
    }
  });

  it('CA-32: responde a GET estudiantes/buscar', () => {
    expect(Reflect.getMetadata(PATH_METADATA, EstudiantesVinculosController)).toBe('estudiantes');
    expect(Reflect.getMetadata(PATH_METADATA, metodo('buscar'))).toBe('buscar');
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('buscar'))).toBe(RequestMethod.GET);
  });

  it('V1: responde a GET y PUT estudiantes/:estudianteId/apoderados', () => {
    expect(Reflect.getMetadata(PATH_METADATA, metodo('apoderadosDeEstudiante'))).toBe(
      ':estudianteId/apoderados',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('apoderadosDeEstudiante'))).toBe(
      RequestMethod.GET,
    );
    expect(Reflect.getMetadata(PATH_METADATA, metodo('reemplazarApoderados'))).toBe(
      ':estudianteId/apoderados',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('reemplazarApoderados'))).toBe(
      RequestMethod.PUT,
    );
  });

  it('V6: audita MODIFICAR_VINCULOS sobre el estudiante', () => {
    expect(Reflect.getMetadata(AUDITAR_KEY, metodo('reemplazarApoderados'))).toMatchObject({
      accion: 'MODIFICAR_VINCULOS',
      entidad: 'estudiante',
    });
  });

  it('el módulo lo registra antes que EstudiantesController, para que `buscar` no caiga en `:id`', () => {
    const controladores = Reflect.getMetadata('controllers', EstudiantesModule) as unknown[];

    expect(controladores).toContain(EstudiantesVinculosController);
    expect(controladores.indexOf(EstudiantesVinculosController)).toBeLessThan(
      controladores.indexOf(EstudiantesController),
    );
  });
});

describe('EstudiantesVinculosController', () => {
  it('CA-32 y V1: delega en los servicios con el criterio, el id de la ruta y el cuerpo', async () => {
    const buscar = { estudiantes: vi.fn().mockResolvedValue([{ estudianteId: 'e1' }]) };
    const vinculos = {
      apoderadosDeEstudiante: vi.fn().mockResolvedValue(['a']),
      reemplazarApoderadosDeEstudiante: vi.fn().mockResolvedValue({ cuentasPendientes: [] }),
    };
    const controlador = new EstudiantesVinculosController(buscar as never, vinculos as never);
    const cuerpo = { apoderados: [] } as unknown as ReemplazarApoderadosDto;

    expect(await controlador.buscar('7123')).toEqual([{ estudianteId: 'e1' }]);
    expect(await controlador.apoderadosDeEstudiante(ID)).toEqual(['a']);
    await controlador.reemplazarApoderados(ID, cuerpo);

    expect(buscar.estudiantes).toHaveBeenCalledWith('7123');
    expect(vinculos.reemplazarApoderadosDeEstudiante).toHaveBeenCalledWith(ID, cuerpo.apoderados);
  });
});
