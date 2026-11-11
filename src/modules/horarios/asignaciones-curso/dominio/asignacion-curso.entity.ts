import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  asignacion_curso as PrismaAsignacionCurso,
} from '@prisma/client';
import { DocenteEntity } from '../../../usuarios/docentes/dominio/docente.entity.js';
import {
  ComponenteCurricularEntity,
  type PrismaComponenteCurricularWithRelations,
} from '../../../estructura-escolar/componentes-curriculares/dominio/componente-curricular.entity.js';
import { HorarioEntity, type PrismaHorarioWithRelations } from '../../horario/dominio/horario.entity.js';

export type PrismaAsignacionCursoWithRelations = PrismaAsignacionCurso & {
  docente_componente?: {
    docente?: Parameters<typeof DocenteEntity.fromPrisma>[0];
    componente_curricular?: PrismaComponenteCurricularWithRelations;
  } | null;
  horario?: PrismaHorarioWithRelations;
};

/**
 * @description Entidad de dominio que representa una asignación de curso
 */
export class AsignacionCursoEntity {
  @ApiProperty({
    description: 'Identificador único de la asignación de curso (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del horario escolar asociado',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  horarioId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del docente asignado',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  docenteId: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del componente curricular asignado',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  componenteCurricularId: string;

  @ApiPropertyOptional({
    description: 'Detalle del docente asignado',
    type: () => DocenteEntity,
  })
  docente?: DocenteEntity;

  @ApiPropertyOptional({
    description: 'Detalle del componente curricular asignado',
    type: () => ComponenteCurricularEntity,
  })
  componenteCurricular?: ComponenteCurricularEntity;

  @ApiPropertyOptional({
    description: 'Detalle del horario escolar asociado',
    type: () => HorarioEntity,
  })
  horario?: HorarioEntity;

  constructor(partial?: Partial<AsignacionCursoEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma (con relaciones opcionales) a AsignacionCursoEntity
   */
  static fromPrisma(
    record: PrismaAsignacionCursoWithRelations,
  ): AsignacionCursoEntity {
    return new AsignacionCursoEntity({
      id: record.id,
      horarioId: record.horario_id,
      docenteId: record.docente_id,
      componenteCurricularId: record.componente_curricular_id,
      docente: record.docente_componente?.docente
        ? DocenteEntity.fromPrisma(record.docente_componente.docente)
        : undefined,
      componenteCurricular: record.docente_componente?.componente_curricular
        ? ComponenteCurricularEntity.fromPrisma(
            record.docente_componente.componente_curricular,
          )
        : undefined,
      horario: record.horario
        ? HorarioEntity.fromPrisma(record.horario)
        : undefined,
    });
  }
}
