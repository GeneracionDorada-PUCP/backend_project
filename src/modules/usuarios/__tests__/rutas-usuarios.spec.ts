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
import { AdministrativosController } from '../roles/api/administrativos.controller.js';
import { BloqueoCuentasController } from '../roles/api/bloqueo-cuentas.controller.js';
import { GestionRolesController } from '../roles/api/gestion-roles.controller.js';
import { PersonasDatosController } from '../roles/api/personas-datos.controller.js';
import { RegistrarEstudianteController } from '../roles/api/registrar-estudiante.controller.js';
import { RegistrarPersonaController } from '../roles/api/registrar-persona.controller.js';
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
  'DELETE /apoderados/:id',
  'DELETE /docentes/:id',
  'DELETE /estudiantes/:id',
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
  'GET /personas/dni/:dni',
  'GET /personas/mi-perfil',
  'GET /usuarios/administrativos',
  'GET /usuarios/apoderados/:apoderadoId/estudiantes',
  'GET /usuarios/apoderados/buscar',
  'GET /usuarios/estudiantes/:estudianteId/apoderados',
  'GET /usuarios/estudiantes/buscar',
  'GET /usuarios/personas/:personaId/cuenta/bloqueo',
  'GET /usuarios/personas/:personaId/roles',
  'PATCH /apoderados/:id',
  'PATCH /docentes/:id',
  'PATCH /estudiantes/:id',
  'PATCH /personas/mi-perfil',
  'PATCH /usuarios/personas/:personaId',
  'POST /apoderados',
  'POST /docentes',
  'POST /estudiantes',
  'POST /usuarios/estudiantes',
  'POST /usuarios/personas',
  'POST /usuarios/personas/:personaId/cuenta/bloquear',
  'POST /usuarios/personas/:personaId/cuenta/desbloquear',
  'PUT /usuarios/apoderados/:apoderadoId/estudiantes',
  'PUT /usuarios/estudiantes/:estudianteId/apoderados',
  'PUT /usuarios/personas/:personaId/roles',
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

  it('un controlador sin rutas no aporta ninguna', () => {
    class Falso {}
    Reflect.defineMetadata('path', '/cosas/', Falso);
    expect(listarRutas([Falso])).toEqual([]);
  });
});
