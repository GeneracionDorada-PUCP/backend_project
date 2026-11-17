/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { ParseUUIDPipe } from '@nestjs/common';
import { GUARDS_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import type { MetadatosAuditoria } from '../../../../auditoria/api/auditar.decorator.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import { FijarRolesDto } from '../dto/fijar-roles.dto.js';
import { GestionRolesController } from '../gestion-roles.controller.js';
import {
  OpcionRolRespuesta,
  ResultadoFijarRolesRespuesta,
  VistaRolesPersonaRespuesta,
} from '../respuestas/vista-roles-persona.respuesta.js';

const CURSO_1 = '3f1c2b5e-8a4d-4e6f-9b1a-2c7d8e9f0a1b';
const CURSO_2 = '7a9d4c3b-1e2f-4a5b-8c6d-0f1e2d3c4b5a';

type Metodo = 'obtener' | 'fijar';

function metodoDe(nombre: Metodo): object {
  return Object.getOwnPropertyDescriptor(GestionRolesController.prototype, nombre)!.value as object;
}

describe('GestionRolesController (metadatos)', () => {
  it('CA-11: exige sesión y deja pasar solo al rol Administrador en ambos métodos', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, GestionRolesController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    for (const nombre of ['obtener', 'fijar'] as const) {
      expect(Reflect.getMetadata(ROLES_KEY, metodoDe(nombre))).toEqual([Rol.ADMINISTRADOR]);
    }
  });

  it('CA-14: audita solo el PUT como MODIFICAR_ROLES sobre persona', () => {
    const auditoria: MetadatosAuditoria | undefined = Reflect.getMetadata(
      AUDITAR_KEY,
      metodoDe('fijar'),
    );

    expect(auditoria).toMatchObject({ accion: 'MODIFICAR_ROLES', entidad: 'persona' });
    expect(Reflect.getMetadata(AUDITAR_KEY, metodoDe('obtener'))).toBeUndefined();
  });

  it.each(['obtener', 'fijar'] as const)('CA-11: %s valida que personaId sea un UUID', (nombre) => {
    const argumentos: Record<string, { data: string; pipes: unknown[] }> = Reflect.getMetadata(
      ROUTE_ARGS_METADATA,
      GestionRolesController,
      nombre,
    );

    const personaId = Object.values(argumentos).find((a) => a.data === 'personaId');
    expect(personaId?.pipes).toContain(ParseUUIDPipe);
  });
});

describe('GestionRolesController', () => {
  it('CA-01: consulta el estado con el id de la persona y la cuenta de la sesión', async () => {
    const vista = { personaId: 'p-1' };
    const servicio = { obtenerEstado: vi.fn().mockResolvedValue(vista) };
    const controlador = new GestionRolesController(servicio as never);

    const respuesta = await controlador.obtener('p-1', 'cuenta-admin');

    expect(respuesta).toBe(vista);
    expect(servicio.obtenerEstado).toHaveBeenCalledWith('p-1', 'cuenta-admin');
  });

  it('CA-01: fija los roles con el cuerpo y pasa el id de la cuenta de la sesión', async () => {
    const resultado = {
      roles: [Rol.DOCENTE],
      advertencias: [],
      perfilesActivados: [],
      perfilesDadosDeBaja: [],
    };
    const servicio = { fijarRoles: vi.fn().mockResolvedValue(resultado) };
    const controlador = new GestionRolesController(servicio as never);

    const respuesta = await controlador.fijar('p-1', { roles: [Rol.DOCENTE] }, 'cuenta-admin');

    expect(respuesta).toBe(resultado);
    expect(servicio.fijarRoles).toHaveBeenCalledWith('p-1', [Rol.DOCENTE], 'cuenta-admin', []);
  });

  it('CA-17: pasa al servicio los cursos elegidos para el perfil de docente', async () => {
    const servicio = { fijarRoles: vi.fn().mockResolvedValue({}) };
    const controlador = new GestionRolesController(servicio as never);

    await controlador.fijar(
      'p-1',
      { roles: [Rol.DOCENTE], cursosIds: [CURSO_1, CURSO_2] },
      'cuenta-admin',
    );

    expect(servicio.fijarRoles).toHaveBeenCalledWith('p-1', [Rol.DOCENTE], 'cuenta-admin', [
      CURSO_1,
      CURSO_2,
    ]);
  });
});

describe('Respuestas de roles (swagger)', () => {
  function propiedades(clase: new () => object): string[] {
    const lista: string[] = Reflect.getMetadata('swagger/apiModelPropertiesArray', clase.prototype);
    return lista.map((clave) => clave.replace(/^:/, ''));
  }

  it('CA-17 y CA-20: la opción expone si el perfil está vigente y la cantidad que bloquea', () => {
    expect(propiedades(OpcionRolRespuesta)).toEqual(
      expect.arrayContaining(['rol', 'marcado', 'tienePerfil', 'editable', 'motivo', 'cantidad']),
    );
  });

  it('CA-19b: la vista expone los cursos anteriores y habla de cuatro roles, no de seis', () => {
    expect(propiedades(VistaRolesPersonaRespuesta)).toContain('cursosAnteriores');
    const opciones: { description: string } = Reflect.getMetadata(
      'swagger/apiModelProperties',
      VistaRolesPersonaRespuesta.prototype,
      'opciones',
    );
    expect(opciones.description).toContain('cuatro');
    expect(opciones.description).not.toContain('seis');
  });

  it('CA-19: el resultado de fijar expone los perfiles activados y dados de baja', () => {
    expect(propiedades(ResultadoFijarRolesRespuesta)).toEqual(
      expect.arrayContaining(['roles', 'advertencias', 'perfilesActivados', 'perfilesDadosDeBaja']),
    );
  });
});

describe('FijarRolesDto', () => {
  async function errores(entrada: unknown): Promise<string[]> {
    const resultado = await validate(plainToInstance(FijarRolesDto, entrada));
    return resultado.flatMap((e) => Object.values(e.constraints ?? {}));
  }

  it('CA-01: acepta nombres de rol válidos', async () => {
    expect(await errores({ roles: [Rol.DIRECTOR, Rol.DOCENTE] })).toEqual([]);
  });

  it('CA-10: acepta un arreglo vacío; que no quede sin roles lo decide el dominio', async () => {
    expect(await errores({ roles: [] })).toEqual([]);
  });

  it('CA-01: rechaza nombres que no son un rol del sistema', async () => {
    expect(await errores({ roles: ['Rector'] })).not.toEqual([]);
  });

  it('CA-01: rechaza roles repetidos', async () => {
    expect(await errores({ roles: [Rol.DOCENTE, Rol.DOCENTE] })).not.toEqual([]);
  });

  it('CA-01: rechaza que roles no sea un arreglo o falte', async () => {
    expect(await errores({ roles: Rol.DOCENTE })).not.toEqual([]);
    expect(await errores({})).not.toEqual([]);
  });

  it('CA-17: cursosIds es opcional y acepta UUID sin repetidos', async () => {
    expect(await errores({ roles: [Rol.DOCENTE] })).toEqual([]);
    expect(await errores({ roles: [Rol.DOCENTE], cursosIds: [CURSO_1, CURSO_2] })).toEqual([]);
    expect(await errores({ roles: [Rol.DOCENTE], cursosIds: [] })).toEqual([]);
  });

  it('CA-17: cursosIds rechaza valores que no son UUID, repetidos o que no son un arreglo', async () => {
    expect(await errores({ roles: [Rol.DOCENTE], cursosIds: ['no-es-uuid'] })).not.toEqual([]);
    expect(await errores({ roles: [Rol.DOCENTE], cursosIds: [CURSO_1, CURSO_1] })).not.toEqual([]);
    expect(await errores({ roles: [Rol.DOCENTE], cursosIds: CURSO_1 })).not.toEqual([]);
  });
});
