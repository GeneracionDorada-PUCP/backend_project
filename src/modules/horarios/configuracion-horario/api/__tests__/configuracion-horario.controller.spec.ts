/* oxlint-disable typescript/unbound-method -- se lee la metadata de roles del método del controlador, no se lo invoca. */
import 'reflect-metadata';

import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';

import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { ArmadoHorariosController } from '../../../armado-horarios/api/armado-horarios.controller.js';
import { ConfiguracionHorarioController } from '../configuracion-horario.controller.js';

describe('permisos de configuración de horarios', () => {
  const reflector = new Reflector();

  it('autoriza solo al Director para consultar y guardar la jornada', () => {
    expect(reflector.get<string[]>(ROLES_KEY, ConfiguracionHorarioController)).toEqual([
      Rol.DIRECTOR,
    ]);
  });

  it('deja la lista de secciones y la matriz de horarios solo al Administrador', () => {
    expect(
      reflector.get<string[]>(ROLES_KEY, ArmadoHorariosController.prototype.listarSecciones),
    ).toEqual([Rol.ADMINISTRADOR]);
    expect(reflector.get<string[]>(ROLES_KEY, ArmadoHorariosController.prototype.obtener)).toEqual([
      Rol.ADMINISTRADOR,
    ]);
  });

  it('mantiene el armado de horarios restringido a Administrador', () => {
    expect(reflector.get<string[]>(ROLES_KEY, ArmadoHorariosController.prototype.crear)).toEqual([
      Rol.ADMINISTRADOR,
    ]);
    expect(
      reflector.get<string[]>(ROLES_KEY, ArmadoHorariosController.prototype.colocarClase),
    ).toEqual([Rol.ADMINISTRADOR]);
  });
});
