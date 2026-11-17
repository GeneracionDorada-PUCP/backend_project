/**
 * @description Pruebas de la visibilidad del estado de la cuenta del apoderado: la lectura está abierta a
 * cualquier usuario autenticado, pero solo el Director y el Administrador reciben el estado.
 */
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ApoderadoEntity } from '../../dominio/apoderado.entity.js';
import { ApoderadosController } from '../apoderados.controller.js';

function apoderadoConEstado(): ApoderadoEntity {
  return new ApoderadoEntity({ id: 'apo-1', estadoCuenta: 'BLOQUEADA' });
}

function crearControlador(): ApoderadosController {
  const servicio = {
    findAll: vi.fn().mockImplementation(() => Promise.resolve([apoderadoConEstado()])),
    findOne: vi.fn().mockImplementation(() => Promise.resolve(apoderadoConEstado())),
  };
  return new ApoderadosController(servicio as never);
}

/** Forma que llega al cliente tras la serialización. */
function json(valor: unknown): unknown {
  return JSON.parse(JSON.stringify(valor));
}

describe('ApoderadosController: estado de la cuenta del apoderado', () => {
  it.each([[[Rol.ADMINISTRADOR]], [[Rol.DIRECTOR]]])(
    'CA-68: una sesión con %j recibe el estado de la cuenta en el listado y en el detalle',
    async (rolesSesion) => {
      const controlador = crearControlador();

      const [enLista] = await controlador.findAll(rolesSesion);
      const detalle = await controlador.findOne('apo-1', rolesSesion);

      expect(enLista.estadoCuenta).toBe('BLOQUEADA');
      expect(detalle.estadoCuenta).toBe('BLOQUEADA');
    },
  );

  it.each([[[Rol.DOCENTE]], [[Rol.APODERADO]], [[Rol.ESTUDIANTE]], [[]]])(
    'CA-68: una sesión con %j no recibe el estado de la cuenta',
    async (rolesSesion) => {
      const controlador = crearControlador();

      const [enLista] = await controlador.findAll(rolesSesion);
      const detalle = await controlador.findOne('apo-1', rolesSesion);

      expect(json(enLista)).not.toHaveProperty('estadoCuenta');
      expect(json(detalle)).not.toHaveProperty('estadoCuenta');
    },
  );
});
