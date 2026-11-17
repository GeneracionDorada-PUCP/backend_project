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
import { ApoderadosModule } from '../../apoderados.module.js';
import { ReemplazarEstudiantesDto } from '../../../vinculos/api/dto/reemplazar-vinculos.dto.js';
import { ApoderadosController } from '../apoderados.controller.js';
import { ApoderadosVinculosController } from '../apoderados-vinculos.controller.js';

type Metodo = 'buscar' | 'estudiantesDeApoderado' | 'reemplazarEstudiantes';

const metodo = (nombre: Metodo): object =>
  Object.getOwnPropertyDescriptor(ApoderadosVinculosController.prototype, nombre)!.value as object;

const ID = '3f1c2b5e-8a4d-4e6f-9b1a-2c7d8e9f0a1b';

describe('ApoderadosVinculosController (metadatos)', () => {
  it('CA-32 y V2: exige sesión y deja pasar solo al Administrador en sus tres rutas', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ApoderadosVinculosController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    for (const nombre of ['buscar', 'estudiantesDeApoderado', 'reemplazarEstudiantes'] as const) {
      expect(Reflect.getMetadata(ROLES_KEY, metodo(nombre))).toEqual([Rol.ADMINISTRADOR]);
    }
  });

  it('CA-32: responde a GET apoderados/buscar', () => {
    expect(Reflect.getMetadata(PATH_METADATA, ApoderadosVinculosController)).toBe('apoderados');
    expect(Reflect.getMetadata(PATH_METADATA, metodo('buscar'))).toBe('buscar');
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('buscar'))).toBe(RequestMethod.GET);
  });

  it('V2: responde a GET y PUT apoderados/:apoderadoId/estudiantes', () => {
    expect(Reflect.getMetadata(PATH_METADATA, metodo('estudiantesDeApoderado'))).toBe(
      ':apoderadoId/estudiantes',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('estudiantesDeApoderado'))).toBe(
      RequestMethod.GET,
    );
    expect(Reflect.getMetadata(PATH_METADATA, metodo('reemplazarEstudiantes'))).toBe(
      ':apoderadoId/estudiantes',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('reemplazarEstudiantes'))).toBe(
      RequestMethod.PUT,
    );
  });

  it('V6: audita MODIFICAR_VINCULOS sobre el apoderado', () => {
    expect(Reflect.getMetadata(AUDITAR_KEY, metodo('reemplazarEstudiantes'))).toMatchObject({
      accion: 'MODIFICAR_VINCULOS',
      entidad: 'apoderado',
    });
  });

  it('el módulo lo registra antes que ApoderadosController, para que `buscar` no caiga en `:id`', () => {
    const controladores = Reflect.getMetadata('controllers', ApoderadosModule) as unknown[];

    expect(controladores).toContain(ApoderadosVinculosController);
    expect(controladores.indexOf(ApoderadosVinculosController)).toBeLessThan(
      controladores.indexOf(ApoderadosController),
    );
  });
});

describe('ApoderadosVinculosController', () => {
  it('CA-32 y V2: delega en los servicios con el criterio, el id de la ruta y el cuerpo', async () => {
    const buscar = { apoderados: vi.fn().mockResolvedValue([{ apoderadoId: 'a1' }]) };
    const vinculos = {
      estudiantesDeApoderado: vi.fn().mockResolvedValue(['e']),
      reemplazarEstudiantesDeApoderado: vi.fn().mockResolvedValue({ estudiantesQuitados: 1 }),
    };
    const controlador = new ApoderadosVinculosController(buscar as never, vinculos as never);
    const cuerpo = { estudiantes: [] } as unknown as ReemplazarEstudiantesDto;

    expect(await controlador.buscar('Quispe')).toEqual([{ apoderadoId: 'a1' }]);
    expect(await controlador.estudiantesDeApoderado(ID)).toEqual(['e']);
    await controlador.reemplazarEstudiantes(ID, cuerpo);

    expect(buscar.apoderados).toHaveBeenCalledWith('Quispe');
    expect(vinculos.reemplazarEstudiantesDeApoderado).toHaveBeenCalledWith(ID, cuerpo.estudiantes);
  });
});
