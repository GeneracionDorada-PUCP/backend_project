import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  competencia as PrismaCompetencia,
  area_curricular as PrismaAreaCurricular,
} from '@prisma/client';
import { AreaCurricularEntity } from '../../areas-curriculares/dominio/area-curricular.entity.js';

export type PrismaCompetenciaWithRelations = PrismaCompetencia & {
  area_curricular?: PrismaAreaCurricular | null;
};

/**
 * @description Entidad de dominio que representa una competencia curricular
 */
export class CompetenciaEntity {
  @ApiProperty({
    description: 'Identificador único de la competencia (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador del área curricular asociada (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  areaCurricularId: string;

  @ApiProperty({
    description: 'Nombre de la competencia',
    example: 'Resuelve problemas de cantidad',
  })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Descripción detallada de la competencia',
    example: 'Consiste en que el estudiante plantee y resuelva problemas de la vida cotidiana...',
    nullable: true,
  })
  descripcion?: string | null;

  @ApiProperty({
    description: 'Ciclo educativo al que aplica la competencia (ej. "VI", "VII")',
    example: 'VI',
  })
  ciclo: string;

  @ApiProperty({
    description: 'Fecha y hora de creación del registro',
  })
  fechaCreacion: Date;

  @ApiProperty({
    description: 'Fecha y hora de última modificación del registro',
  })
  fechaModificacion: Date;

  @ApiPropertyOptional({
    description: 'Fecha y hora de borrado lógico (null si está activo)',
    nullable: true,
  })
  fechaEliminacion?: Date | null;

  @ApiPropertyOptional({
    description: 'Área curricular a la que pertenece la competencia',
    type: () => AreaCurricularEntity,
  })
  areaCurricular?: AreaCurricularEntity;

  constructor(partial?: Partial<CompetenciaEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma (con relaciones opcionales) a CompetenciaEntity
   */
  static fromPrisma(record: PrismaCompetenciaWithRelations): CompetenciaEntity {
    return new CompetenciaEntity({
      id: record.id,
      areaCurricularId: record.area_curricular_id,
      nombre: record.nombre,
      descripcion: record.descripcion,
      ciclo: record.ciclo,
      fechaCreacion: record.fecha_creacion,
      fechaModificacion: record.fecha_modificacion,
      fechaEliminacion: record.fecha_eliminacion,
      areaCurricular: record.area_curricular
        ? AreaCurricularEntity.fromPrisma(record.area_curricular)
        : undefined,
    });
  }
}
