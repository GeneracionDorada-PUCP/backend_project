/**
 * @description Pruebas de la visibilidad de los roles de la cuenta en las lecturas de docentes: solo
 * quien tiene el rol Administrador los recibe.
 */
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { DocenteEntity } from '../../dominio/docente.entity.js';
import { DocentesController } from '../docentes.controller.js';

function docenteConRoles(): DocenteEntity {
  return new DocenteEntity({
    id: 'docente-1',
    roles: [Rol.DOCENTE, Rol.DIRECTOR],
    estadoCuenta: 'BLOQUEADA',
  });
}

function crearControlador(): DocentesController {
  const servicio = {
    findAll: vi.fn().mockImplementation(() => Promise.resolve([docenteConRoles()])),
    findOne: vi.fn().mockImplementation(() => Promise.resolve(docenteConRoles())),
    create: vi.fn().mockImplementation(() => Promise.resolve(docenteConRoles())),
    update: vi.fn().mockImplementation(() => Promise.resolve(docenteConRoles())),
  };
  return new DocentesController(servicio as never);
}

/** Forma que llega al cliente tras la serialización. */
function json(valor: unknown): unknown {
  return JSON.parse(JSON.stringify(valor));
}

describe('DocentesController: estado de la cuenta del docente', () => {
  it.each([[[Rol.ADMINISTRADOR]], [[Rol.DIRECTOR]]])(
    'CA-68: una sesión con %j recibe el estado de la cuenta en el listado y en el detalle',
    async (rolesSesion) => {
      const controlador = crearControlador();

      const [enLista] = await controlador.findAll({}, rolesSesion);
      const detalle = await controlador.findOne('docente-1', rolesSesion);

      expect(enLista.estadoCuenta).toBe('BLOQUEADA');
      expect(detalle.estadoCuenta).toBe('BLOQUEADA');
    },
  );

  it.each([[[Rol.DOCENTE]], [[Rol.ESTUDIANTE]]])(
    'CA-68: una sesión con %j no recibe el estado de la cuenta',
    async (rolesSesion) => {
      const controlador = crearControlador();

      const [enLista] = await controlador.findAll({}, rolesSesion);
      const detalle = await controlador.findOne('docente-1', rolesSesion);

      expect(json(enLista)).not.toHaveProperty('estadoCuenta');
      expect(json(detalle)).not.toHaveProperty('estadoCuenta');
    },
  );
});

describe('DocentesController: roles de la cuenta del docente', () => {
  it('CA-16: el Administrador recibe roles en el listado y en el detalle', async () => {
    const controlador = crearControlador();

    const [enLista] = await controlador.findAll({}, [Rol.ADMINISTRADOR]);
    const detalle = await controlador.findOne('docente-1', [Rol.ADMINISTRADOR]);

    expect(enLista.roles).toEqual([Rol.DOCENTE, Rol.DIRECTOR]);
    expect(detalle.roles).toEqual([Rol.DOCENTE, Rol.DIRECTOR]);
  });

  it('CA-16: el Administrador recibe roles al registrar y al actualizar un docente', async () => {
    const controlador = crearControlador();

    const creado = await controlador.create({} as never, [Rol.ADMINISTRADOR]);
    const actualizado = await controlador.update('docente-1', {}, [Rol.ADMINISTRADOR]);

    expect(creado.roles).toEqual([Rol.DOCENTE, Rol.DIRECTOR]);
    expect(actualizado.roles).toEqual([Rol.DOCENTE, Rol.DIRECTOR]);
  });

  it('CA-11: el Director no recibe roles al registrar ni al actualizar un docente', async () => {
    const controlador = crearControlador();

    const creado = await controlador.create({} as never, [Rol.DIRECTOR]);
    const actualizado = await controlador.update('docente-1', {}, [Rol.DIRECTOR]);

    expect(json(creado)).not.toHaveProperty('roles');
    expect(json(actualizado)).not.toHaveProperty('roles');
  });

  it.each([[[Rol.DOCENTE]], [[Rol.ESTUDIANTE]], [[Rol.DIRECTOR]]])(
    'CA-11: una sesión con %j no recibe roles en el listado ni en el detalle',
    async (rolesSesion) => {
      const controlador = crearControlador();

      const [enLista] = await controlador.findAll({}, rolesSesion);
      const detalle = await controlador.findOne('docente-1', rolesSesion);

      expect(json(enLista)).not.toHaveProperty('roles');
      expect(json(detalle)).not.toHaveProperty('roles');
    },
  );
});
