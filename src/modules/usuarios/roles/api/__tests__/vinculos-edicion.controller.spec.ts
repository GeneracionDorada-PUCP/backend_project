/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { type BadRequestException, RequestMethod, ValidationPipe } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import { RolesModule } from '../../roles.module.js';
import {
  ReemplazarApoderadosDto,
  ReemplazarEstudiantesDto,
} from '../../../vinculos/api/dto/reemplazar-vinculos.dto.js';
import { VinculosEdicionController } from '../vinculos-edicion.controller.js';

type Metodo =
  | 'apoderadosDeEstudiante'
  | 'reemplazarApoderados'
  | 'estudiantesDeApoderado'
  | 'reemplazarEstudiantes';

const metodo = (nombre: Metodo): object =>
  Object.getOwnPropertyDescriptor(VinculosEdicionController.prototype, nombre)!.value as object;

const ID = '3f1c2b5e-8a4d-4e6f-9b1a-2c7d8e9f0a1b';

describe('VinculosEdicionController (metadatos)', () => {
  it('V1: exige sesión y deja pasar solo al Administrador en sus cuatro rutas', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, VinculosEdicionController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    for (const nombre of [
      'apoderadosDeEstudiante',
      'reemplazarApoderados',
      'estudiantesDeApoderado',
      'reemplazarEstudiantes',
    ] as const) {
      expect(Reflect.getMetadata(ROLES_KEY, metodo(nombre))).toEqual([Rol.ADMINISTRADOR]);
    }
  });

  it('V1: responde a GET y PUT usuarios/estudiantes/:estudianteId/apoderados', () => {
    expect(Reflect.getMetadata(PATH_METADATA, VinculosEdicionController)).toBe('usuarios');
    expect(Reflect.getMetadata(PATH_METADATA, metodo('apoderadosDeEstudiante'))).toBe(
      'estudiantes/:estudianteId/apoderados',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('apoderadosDeEstudiante'))).toBe(
      RequestMethod.GET,
    );
    expect(Reflect.getMetadata(PATH_METADATA, metodo('reemplazarApoderados'))).toBe(
      'estudiantes/:estudianteId/apoderados',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('reemplazarApoderados'))).toBe(
      RequestMethod.PUT,
    );
  });

  it('V2: responde a GET y PUT usuarios/apoderados/:apoderadoId/estudiantes', () => {
    expect(Reflect.getMetadata(PATH_METADATA, metodo('estudiantesDeApoderado'))).toBe(
      'apoderados/:apoderadoId/estudiantes',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('estudiantesDeApoderado'))).toBe(
      RequestMethod.GET,
    );
    expect(Reflect.getMetadata(PATH_METADATA, metodo('reemplazarEstudiantes'))).toBe(
      'apoderados/:apoderadoId/estudiantes',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, metodo('reemplazarEstudiantes'))).toBe(
      RequestMethod.PUT,
    );
  });

  it('V6: audita MODIFICAR_VINCULOS sobre el estudiante o el apoderado', () => {
    const meta = (nombre: Metodo) =>
      Reflect.getMetadata(AUDITAR_KEY, metodo(nombre)) as { accion: string; entidad: string };

    expect(meta('reemplazarApoderados')).toMatchObject({
      accion: 'MODIFICAR_VINCULOS',
      entidad: 'estudiante',
    });
    expect(meta('reemplazarEstudiantes')).toMatchObject({
      accion: 'MODIFICAR_VINCULOS',
      entidad: 'apoderado',
    });
  });

  it('V1: el módulo de roles registra el controlador', () => {
    expect(Reflect.getMetadata('controllers', RolesModule)).toContain(VinculosEdicionController);
  });
});

describe('VinculosEdicionController', () => {
  it('V1 y V2: delega en el servicio con el id de la ruta y el cuerpo', async () => {
    const servicio = {
      apoderadosDeEstudiante: vi.fn().mockResolvedValue(['a']),
      estudiantesDeApoderado: vi.fn().mockResolvedValue(['e']),
      reemplazarApoderadosDeEstudiante: vi.fn().mockResolvedValue({ cuentasPendientes: [] }),
      reemplazarEstudiantesDeApoderado: vi.fn().mockResolvedValue({ estudiantesQuitados: 1 }),
    };
    const controlador = new VinculosEdicionController(servicio as never);
    const cuerpoA = { apoderados: [] } as unknown as ReemplazarApoderadosDto;
    const cuerpoE = { estudiantes: [] } as unknown as ReemplazarEstudiantesDto;

    expect(await controlador.apoderadosDeEstudiante(ID)).toEqual(['a']);
    expect(await controlador.estudiantesDeApoderado(ID)).toEqual(['e']);
    await controlador.reemplazarApoderados(ID, cuerpoA);
    await controlador.reemplazarEstudiantes(ID, cuerpoE);

    expect(servicio.reemplazarApoderadosDeEstudiante).toHaveBeenCalledWith(ID, cuerpoA.apoderados);
    expect(servicio.reemplazarEstudiantesDeApoderado).toHaveBeenCalledWith(ID, cuerpoE.estudiantes);
  });
});

describe('Cuerpos de reemplazo (ValidationPipe real)', () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true });
  const mensajes = async (metatype: new () => object, cuerpo: unknown): Promise<string[]> => {
    try {
      await pipe.transform(cuerpo, { type: 'body', metatype });
      return [];
    } catch (error) {
      const { message } = (error as BadRequestException).getResponse() as {
        message: string | string[];
      };
      return [message].flat();
    }
  };

  it('V1: acepta apoderados existentes y rechaza parentesco inválido', async () => {
    const bueno = { apoderados: [{ apoderadoId: ID, parentesco: 'MADRE', esPrincipal: true }] };
    const malo = { apoderados: [{ apoderadoId: ID, parentesco: 'PRIMO', esPrincipal: true }] };

    expect(await mensajes(ReemplazarApoderadosDto, bueno)).toEqual([]);
    expect(await mensajes(ReemplazarApoderadosDto, malo)).toEqual(
      expect.arrayContaining([expect.stringContaining('El parentesco no es válido')]),
    );
  });

  it('V2: un cuerpo sin la lista de estudiantes se rechaza, y una lista vacía se acepta', async () => {
    expect((await mensajes(ReemplazarEstudiantesDto, {})).length).toBeGreaterThan(0);
    expect(await mensajes(ReemplazarEstudiantesDto, { estudiantes: [] })).toEqual([]);
  });

  it('V2: un estudiante nuevo exige género', async () => {
    const sinGenero = {
      estudiantes: [
        {
          nuevo: {
            nombres: 'Ana',
            apellidoPaterno: 'Pérez',
            dni: '71234568',
            fechaNacimiento: '2012-03-01',
            genero: '',
          },
          parentesco: 'MADRE',
          esPrincipal: true,
        },
      ],
    };

    expect(await mensajes(ReemplazarEstudiantesDto, sinGenero)).toEqual(
      expect.arrayContaining([expect.stringContaining('El género es obligatorio')]),
    );
  });
});
