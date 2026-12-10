import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  entregable as PrismaEntregable,
  evidencia as PrismaEvidencia,
  estado_entregable,
} from '@prisma/client';
import {
  AsignacionCursoEntity,
  type PrismaAsignacionCursoWithRelations,
} from '../../../horarios/asignaciones-curso/dominio/asignacion-curso.entity.js';
import {
  CompetenciaEntity,
  type PrismaCompetenciaWithRelations,
} from '../../../estructura-escolar/competencias/dominio/competencia.entity.js';
import { competenciasDe, type CompetenciaAsociada } from './competencias-entregable.js';
import {
  PeriodoAcademicoEntity,
  type PrismaPeriodoAcademicoWithRelations,
} from '../../../estructura-escolar/periodos-academicos/dominio/periodo-academico.entity.js';

export type PrismaEntregableWithRelations = PrismaEntregable & {
  asignacion_curso?: PrismaAsignacionCursoWithRelations;
  competencia?: PrismaCompetenciaWithRelations | null;
  entregable_competencia?: { competencia: CompetenciaAsociada }[];
  periodo_academico?: PrismaPeriodoAcademicoWithRelations;
  entregable?: PrismaEntregable | null;
  other_entregable?: PrismaEntregable[];
  evidencia?: PrismaEvidencia[];
};

/**
 * @fileoverview Entidad de dominio que representa un entregable académico en el sistema.
 * @author Franklin Muñoz Palomino / Generación Dorada
 * @date 02/10/2026
 * @description Modela la estructura jerárquica, metadatos, fechas límites y ponderaciones de los entregables académicos.
 */
export class EntregableEntity {
  @ApiProperty({
    description: 'Identificador único del entregable (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiPropertyOptional({
    description: 'Identificador del entregable padre en estructura jerárquica (UUID)',
    nullable: true,
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  entregablePadreId?: string | null;

  @ApiPropertyOptional({
    description: 'Identificador de la competencia curricular vinculada (UUID)',
    nullable: true,
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  competenciaId?: string | null;

  @ApiPropertyOptional({
    description: 'Todas las competencias que evalúa el entregable (UUID); la primera es la principal',
    type: [String],
  })
  competenciasIds?: string[];

  @ApiProperty({
    description: 'Identificador único (UUID) de la asignación de curso',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  asignacionCursoId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del periodo académico',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  periodoAcademicoId: string;

  @ApiProperty({
    description: 'Título o nombre descriptivo del entregable',
    example: 'Evaluación Parcial de Matemática',
  })
  titulo: string;

  @ApiProperty({
    description: 'Descripción detallada o consigna de la entrega (obligatoria)',
    example: 'Resolver ejercicios del capítulo 3 y subir en PDF',
  })
  descripcion: string;

  @ApiPropertyOptional({
    description: 'Fecha y hora límite de entrega (opcional)',
    nullable: true,
    example: '2026-05-15T23:59:59.000Z',
  })
  fechaLimite?: Date | null;

  @ApiProperty({
    description: 'Peso relativo del entregable dentro del componente curricular (0 a 100)',
    example: 25.5,
  })
  pesoComponente: number;

  @ApiProperty({
    description: 'Estado actual del entregable',
    enum: estado_entregable,
    example: estado_entregable.BORRADOR,
  })
  estado: estado_entregable;

  @ApiProperty({
    description: 'Fecha de creación del entregable',
  })
  fechaCreacion: Date;

  @ApiProperty({
    description: 'Fecha de última modificación del entregable',
  })
  fechaModificacion: Date;

  @ApiPropertyOptional({
    description: 'Fecha de borrado lógico (null si está activo)',
    nullable: true,
  })
  fechaEliminacion?: Date | null;

  @ApiPropertyOptional({
    description: 'Detalle de la asignación de curso vinculada',
    type: () => AsignacionCursoEntity,
  })
  asignacionCurso?: AsignacionCursoEntity;

  @ApiPropertyOptional({
    description: 'Detalle de la competencia curricular vinculada',
    type: () => CompetenciaEntity,
  })
  competencia?: CompetenciaEntity;

  @ApiPropertyOptional({
    description: 'Detalle del periodo académico vinculado',
    type: () => PeriodoAcademicoEntity,
  })
  periodoAcademico?: PeriodoAcademicoEntity;

  @ApiPropertyOptional({
    description: 'Detalle del entregable padre (si es un sub-entregable)',
    type: () => EntregableEntity,
  })
  entregablePadre?: EntregableEntity;

  @ApiPropertyOptional({
    description: 'Lista de sub-entregables hijos',
    type: () => [EntregableEntity],
  })
  subEntregables?: EntregableEntity[];

  constructor(partial?: Partial<EntregableEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a EntregableEntity
   */
  static fromPrisma(record: PrismaEntregableWithRelations): EntregableEntity {
    return new EntregableEntity({
      id: record.id,
      entregablePadreId: record.entregable_padre_id,
      competenciaId: record.competencia_id,
      competenciasIds: record.entregable_competencia
        ? competenciasDe(record).map(({ id }) => id)
        : undefined,
      asignacionCursoId: record.asignacion_curso_id,
      periodoAcademicoId: record.periodo_academico_id,
      titulo: record.titulo,
      descripcion: record.descripcion ?? '',
      fechaLimite: record.fecha_limite,
      pesoComponente: record.peso_componente ? Number(record.peso_componente) : 0,
      estado: record.estado,
      fechaCreacion: record.fecha_creacion,
      fechaModificacion: record.fecha_modificacion,
      fechaEliminacion: record.fecha_eliminacion,
      asignacionCurso: record.asignacion_curso
        ? AsignacionCursoEntity.fromPrisma(record.asignacion_curso)
        : undefined,
      competencia: record.competencia
        ? CompetenciaEntity.fromPrisma(record.competencia)
        : undefined,
      periodoAcademico: record.periodo_academico
        ? PeriodoAcademicoEntity.fromPrisma(record.periodo_academico)
        : undefined,
      entregablePadre: record.entregable
        ? EntregableEntity.fromPrisma(record.entregable)
        : undefined,
      subEntregables: record.other_entregable
        ? record.other_entregable.map((sub) => EntregableEntity.fromPrisma(sub))
        : undefined,
    });
  }
}
