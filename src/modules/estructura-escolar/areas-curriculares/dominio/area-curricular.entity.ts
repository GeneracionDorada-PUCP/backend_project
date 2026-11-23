import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  area_curricular as PrismaAreaCurricular,
  competencia as PrismaCompetencia,
} from '@prisma/client';

export interface CompetenciaResumen {
  id: string;
  nombre: string;
  descripcion?: string | null;
  ciclo: string;
}

export type PrismaAreaCurricularConCompetencias = PrismaAreaCurricular & {
  competencia?: PrismaCompetencia[];
};

/**
 * @description Entidad de dominio que representa un área curricular
 */
export class AreaCurricularEntity {
  @ApiProperty({
    description: 'Identificador único del área curricular (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Nombre del área curricular',
    example: 'Matemática',
  })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Descripción del área curricular',
    example: 'Desarrollo del pensamiento lógico-matemático y resolución de problemas',
    nullable: true,
  })
  descripcion?: string | null;

  @ApiProperty({
    description: 'Indica si el área curricular está vigente',
    example: true,
  })
  vigencia: boolean;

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
    description: 'Lista de competencias asignadas al área curricular',
  })
  competencias?: CompetenciaResumen[];

  constructor(partial?: Partial<AreaCurricularEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a AreaCurricularEntity
   */
  static fromPrisma(record: PrismaAreaCurricularConCompetencias): AreaCurricularEntity {
    return new AreaCurricularEntity({
      id: record.id,
      nombre: record.nombre,
      descripcion: record.descripcion,
      vigencia: record.vigencia,
      fechaCreacion: record.fecha_creacion,
      fechaModificacion: record.fecha_modificacion,
      fechaEliminacion: record.fecha_eliminacion,
      competencias: record.competencia
        ? record.competencia.map((c) => ({
            id: c.id,
            nombre: c.nombre,
            descripcion: c.descripcion,
            ciclo: c.ciclo,
          }))
        : undefined,
    });
  }
}
