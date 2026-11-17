/**
 * @description Red de seguridad del refactor de `usuarios`: las rutas HTTP que declaran sus controladores.
 * Cada movimiento del refactor actualiza `RUTAS_ESPERADAS` junto con el cambio. Las tres rutas de docentes
 * que consume Académico no pueden cambiar.
 */
import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { ApoderadosController } from '../apoderados/api/apoderados.controller.js';
import { DocentesController } from '../docentes/api/docentes.controller.js';
import { EstudiantesController } from '../estudiantes/api/estudiantes.controller.js';
import { PersonasController } from '../personas/api/personas.controller.js';
import { PersonasDatosController } from '../personas/api/personas-datos.controller.js';
import { PersonasModule } from '../personas/personas.module.js';
import { AdministrativosController } from '../administrativos/api/administrativos.controller.js';
import { BloqueoCuentasController } from '../personas/api/bloqueo-cuentas.controller.js';
import { GestionRolesController } from '../personas/api/gestion-roles.controller.js';
import { RegistrarEstudianteController } from '../roles/api/registrar-estudiante.controller.js';
import { RegistrarPersonaController } from '../personas/api/registrar-persona.controller.js';
import { VinculosBusquedaController } from '../roles/api/vinculos-busqueda.controller.js';
import { VinculosEdicionController } from '../roles/api/vinculos-edicion.controller.js';
import { listarRutas } from './listar-rutas.js';

const CONTROLADORES = [
  ApoderadosController,
  DocentesController,
  EstudiantesController,
  PersonasController,
  AdministrativosController,
  BloqueoCuentasController,
  GestionRolesController,
  PersonasDatosController,
  RegistrarEstudianteController,
  RegistrarPersonaController,
  VinculosBusquedaController,
  VinculosEdicionController,
];

/** Rutas de docentes que consume el módulo de Académico: se mantienen tal cual. */
const RUTAS_DE_ACADEMICO = [
  'GET /docentes',
  'GET /docentes/:id/asignaciones',
  'GET /docentes/me/asignaciones',
];

const RUTAS_ESPERADAS = [
  'GET /administrativos',
  'GET /apoderados',
  'GET /apoderados/:id',
  'GET /docentes',
  'GET /docentes/:id',
  'GET /docentes/:id/asignaciones',
  'GET /docentes/:id/tutorias',
  'GET /docentes/me/asignaciones',
  'GET /docentes/me/asignaciones/:asignacionId',
  'GET /estudiantes',
  'GET /estudiantes/:id',
  'GET /personas',
  'GET /personas/:personaId/cuenta/bloqueo',
  'GET /personas/:personaId/roles',
  'GET /personas/dni/:dni',
  'GET /personas/mi-perfil',
  'GET /usuarios/apoderados/:apoderadoId/estudiantes',
  'GET /usuarios/apoderados/buscar',
  'GET /usuarios/estudiantes/:estudianteId/apoderados',
  'GET /usuarios/estudiantes/buscar',
  'PATCH /apoderados/:id',
  'PATCH /docentes/:id',
  'PATCH /estudiantes/:id',
  'PATCH /personas/:personaId',
  'PATCH /personas/mi-perfil',
  'POST /personas',
  'POST /personas/:personaId/cuenta/bloquear',
  'POST /personas/:personaId/cuenta/desbloquear',
  'POST /usuarios/estudiantes',
  'PUT /personas/:personaId/roles',
  'PUT /usuarios/apoderados/:apoderadoId/estudiantes',
  'PUT /usuarios/estudiantes/:estudianteId/apoderados',
];

describe('rutas de los controladores de usuarios', () => {
  const rutas = listarRutas(CONTROLADORES);

  it('coinciden con el mapa esperado', () => {
    expect(rutas).toEqual(RUTAS_ESPERADAS);
  });

  it('mantienen las rutas de docentes que consume Académico', () => {
    for (const ruta of RUTAS_DE_ACADEMICO) {
      expect(rutas).toContain(ruta);
    }
  });

  it('PATCH /personas/mi-perfil se registra antes que PATCH /personas/:personaId', () => {
    const controladores = Reflect.getMetadata('controllers', PersonasModule) as unknown[];

    expect(controladores.indexOf(PersonasController)).toBeLessThan(
      controladores.indexOf(PersonasDatosController),
    );
  });

  it('un controlador sin rutas no aporta ninguna', () => {
    class Falso {}
    Reflect.defineMetadata('path', '/cosas/', Falso);
    expect(listarRutas([Falso])).toEqual([]);
  });
});
