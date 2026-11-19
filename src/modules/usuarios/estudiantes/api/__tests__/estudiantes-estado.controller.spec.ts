/**
 * @description Pruebas de quién recibe el estado del estudiante: solo el Administrador y el Director.
 */
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { EstudianteEntity } from '../../dominio/estudiante.entity.js';
import type { EstudiantesService } from '../../aplicacion/estudiantes.service.js';
import { EstudiantesController } from '../estudiantes.controller.js';

const ID = '11111111-1111-4111-8111-111111111111';

function estudianteConEstado(): EstudianteEntity {
  return new EstudianteEntity({ id: 'est-1', estado: 'INACTIVO' });
}

function crearControlador(): EstudiantesController {
  const servicio = {
    findAll: vi.fn().mockImplementation(() => Promise.resolve([estudianteConEstado()])),
    findOne: vi.fn().mockImplementation(() => Promise.resolve(estudianteConEstado())),
  } as unknown as EstudiantesService;
  return new EstudiantesController(servicio);
}

const json = (valor: unknown): object => JSON.parse(JSON.stringify(valor)) as object;

describe('EstudiantesController: estado del estudiante', () => {
  it.each([[[Rol.ADMINISTRADOR]], [[Rol.DIRECTOR]], [[Rol.DOCENTE, Rol.DIRECTOR]]])(
    'CA-68: una sesión con %j recibe el estado en la lista y en el detalle',
    async (rolesSesion) => {
      const controlador = crearControlador();

      const [enLista] = await controlador.findAll(rolesSesion);
      const detalle = await controlador.findOne(ID, rolesSesion);

      expect(enLista.estado).toBe('INACTIVO');
      expect(detalle.estado).toBe('INACTIVO');
    },
  );

  it.each([[[Rol.DOCENTE]], [[Rol.APODERADO]], [[Rol.ESTUDIANTE]], [undefined]])(
    'CA-68: una sesión con %j no recibe el estado',
    async (rolesSesion) => {
      const controlador = crearControlador();

      const [enLista] = await controlador.findAll(rolesSesion);
      const detalle = await controlador.findOne(ID, rolesSesion);

      expect(json(enLista)).not.toHaveProperty('estado');
      expect(json(detalle)).not.toHaveProperty('estado');
    },
  );
});
