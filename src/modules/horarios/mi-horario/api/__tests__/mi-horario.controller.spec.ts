/* oxlint-disable typescript/unbound-method -- se lee la metadata de roles del método del controlador, no se lo invoca. */
import 'reflect-metadata';

import { Reflector } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';

import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { FiltroMiHorarioDto } from '../dto/filtro-mi-horario.dto.js';
import { MiHorarioController } from '../mi-horario.controller.js';

describe('MiHorarioController', () => {
  it('autoriza solo al rol Docente', () => {
    const reflector = new Reflector();

    expect(reflector.get<string[]>(ROLES_KEY, MiHorarioController.prototype.obtener)).toEqual([
      Rol.DOCENTE,
    ]);
  });

  it('consulta con la cuenta de la sesión y el año del filtro', async () => {
    const vista = { anioEscolarId: 'a26' };
    const servicio = { obtener: vi.fn().mockResolvedValue(vista) };
    const controlador = new MiHorarioController(servicio as never);

    const respuesta = await controlador.obtener('cuenta-1', { anioEscolarId: 'a26' });

    expect(respuesta).toBe(vista);
    expect(servicio.obtener).toHaveBeenCalledWith('cuenta-1', 'a26');
  });

  it('sin año en el filtro, el año lo elige el servicio', async () => {
    const servicio = { obtener: vi.fn().mockResolvedValue({}) };
    const controlador = new MiHorarioController(servicio as never);

    await controlador.obtener('cuenta-1', {});

    expect(servicio.obtener).toHaveBeenCalledWith('cuenta-1', undefined);
  });
});

describe('FiltroMiHorarioDto', () => {
  async function errores(entrada: unknown): Promise<string[]> {
    const resultado = await validate(plainToInstance(FiltroMiHorarioDto, entrada));
    return resultado.flatMap((e) => Object.values(e.constraints ?? {}));
  }

  it('acepta que no venga el año', async () => {
    expect(await errores({})).toEqual([]);
  });

  it('acepta un UUID v4', async () => {
    expect(await errores({ anioEscolarId: '7a1e3c5b-2d4f-4a6b-8c9d-0e1f2a3b4c5d' })).toEqual([]);
  });

  it('rechaza un año que no es UUID', async () => {
    expect(await errores({ anioEscolarId: '2026' })).toEqual([
      'anioEscolarId debe ser un UUID v4 válido',
    ]);
  });
});
