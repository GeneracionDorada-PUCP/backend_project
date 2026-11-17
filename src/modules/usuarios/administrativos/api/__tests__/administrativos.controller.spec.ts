/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import { AdministrativosController } from '../administrativos.controller.js';
import { FiltroAdministrativosDto } from '../dto/filtro-administrativos.dto.js';

describe('AdministrativosController (metadatos)', () => {
  it('CA-11: exige sesión y deja pasar solo al rol Administrador', () => {
    const listar = Object.getOwnPropertyDescriptor(AdministrativosController.prototype, 'listar')!
      .value as object;

    expect(Reflect.getMetadata(GUARDS_METADATA, AdministrativosController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, listar)).toEqual([Rol.ADMINISTRADOR]);
  });
});

describe('AdministrativosController', () => {
  it('CA-12: lista con el filtro recibido', async () => {
    const lista = { items: [], resumen: { directores: 0, administradores: 0 } };
    const servicio = { listar: vi.fn().mockResolvedValue(lista) };
    const controlador = new AdministrativosController(servicio as never);

    const respuesta = await controlador.listar({ busqueda: 'ana', rol: Rol.DIRECTOR });

    expect(respuesta).toBe(lista);
    expect(servicio.listar).toHaveBeenCalledWith({ busqueda: 'ana', rol: Rol.DIRECTOR });
  });
});

describe('FiltroAdministrativosDto', () => {
  async function validar(entrada: object): Promise<{ errores: string[]; dto: object }> {
    const dto = plainToInstance(FiltroAdministrativosDto, entrada);
    const resultado = await validate(dto);
    return { errores: resultado.flatMap((e) => Object.values(e.constraints ?? {})), dto };
  }

  it('CA-11: acepta Director y Administrador, o ningún filtro', async () => {
    expect((await validar({ rol: Rol.DIRECTOR })).errores).toEqual([]);
    expect((await validar({ rol: Rol.ADMINISTRADOR })).errores).toEqual([]);
    expect((await validar({})).errores).toEqual([]);
  });

  it('CA-11: rechaza cualquier otro rol', async () => {
    expect((await validar({ rol: Rol.DOCENTE })).errores).not.toEqual([]);
    expect((await validar({ rol: 'Rector' })).errores).not.toEqual([]);
  });

  it('CA-12: trata los textos vacíos como ausentes y recorta la búsqueda', async () => {
    const vacios = await validar({ busqueda: '', rol: '' });
    const conEspacios = await validar({ busqueda: '  ana ' });

    expect(vacios.errores).toEqual([]);
    expect(vacios.dto).toMatchObject({ busqueda: undefined, rol: undefined });
    expect(conEspacios.dto).toMatchObject({ busqueda: 'ana' });
  });
});
