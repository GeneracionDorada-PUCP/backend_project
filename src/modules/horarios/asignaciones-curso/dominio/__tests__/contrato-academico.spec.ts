import { estado_entregable, estado_horario, Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { EntregableEntity } from '../../../../academico/entregables/dominio/entregable.entity.js';
import { HorarioEntity } from '../../../horario/dominio/horario.entity.js';
import { AsignacionCursoEntity } from '../asignacion-curso.entity.js';

/**
 * Contrato con Académico: su entidad de entregable anida la asignación de curso (y su horario)
 * mediante estas dos clases. Si estas pruebas fallan, un cambio en Horarios rompió ese uso.
 */

const FECHA = new Date('2026-10-18T10:00:00Z');

const registroHorario = {
  id: 'horario-1',
  seccion_grado_anio_id: 'seccion-1',
  aprobado_por_id: null,
  estado: estado_horario.BORRADOR,
  fecha_creacion: FECHA,
  fecha_publicacion: null,
  fecha_modificacion: FECHA,
};

const registroAsignacion = {
  id: 'asignacion-1',
  horario_id: 'horario-1',
  docente_id: 'docente-1',
  componente_curricular_id: 'componente-1',
};

describe('contrato con Académico: AsignacionCursoEntity', () => {
  it('mapea los identificadores de una asignación', () => {
    const entidad = AsignacionCursoEntity.fromPrisma(registroAsignacion);

    expect(entidad).toMatchObject({
      id: 'asignacion-1',
      horarioId: 'horario-1',
      docenteId: 'docente-1',
      componenteCurricularId: 'componente-1',
    });
    expect(entidad.horario).toBeUndefined();
  });

  it('anida el horario cuando viene con la asignación', () => {
    const entidad = AsignacionCursoEntity.fromPrisma({
      ...registroAsignacion,
      horario: registroHorario,
    });

    expect(entidad.horario).toBeInstanceOf(HorarioEntity);
    expect(entidad.horario).toMatchObject({ id: 'horario-1', estado: estado_horario.BORRADOR });
  });
});

describe('contrato con Académico: EntregableEntity', () => {
  it('anida la asignación de curso dentro del entregable', () => {
    const entregable = EntregableEntity.fromPrisma({
      id: 'entregable-1',
      entregable_padre_id: null,
      competencia_id: null,
      asignacion_curso_id: 'asignacion-1',
      periodo_academico_id: 'periodo-1',
      titulo: 'Práctica 1',
      descripcion: null,
      fecha_limite: FECHA,
      peso_componente: new Prisma.Decimal(10),
      estado: estado_entregable.BORRADOR,
      fecha_creacion: FECHA,
      fecha_modificacion: FECHA,
      fecha_eliminacion: null,
      asignacion_curso: registroAsignacion,
    });

    expect(entregable.asignacionCurso).toBeInstanceOf(AsignacionCursoEntity);
    expect(entregable.asignacionCurso).toMatchObject({
      id: 'asignacion-1',
      docenteId: 'docente-1',
    });
  });
});
