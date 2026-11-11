import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  cuenta_usuario as PrismaCuentaUsuario,
  horario as PrismaHorario,
  estado_horario,
} from '@prisma/client';
import {
  SeccionGradoAnioEntity,
  type PrismaSeccionWithRelations,
} from '../../../estructura-escolar/secciones-grado-anio/dominio/seccion-grado-anio.entity.js';
import type { PrismaAsignacionCursoWithRelations } from '../../asignaciones-curso/dominio/asignacion-curso.entity.js';

export type PrismaHorarioWithRelations = PrismaHorario & {
  seccion_grado_anio?: PrismaSeccionWithRelations;
  cuenta_usuario?: PrismaCuentaUsuario | null;
  asignacion_curso?: PrismaAsignacionCursoWithRelations[];
};

/**
 * @description Entidad de dominio que representa un horario escolar
 */
export class HorarioEntity {
  @ApiProperty({
    description: 'Identificador único del horario (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador único (UUID) de la sección grado año',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  seccionGradoAnioId: string;

  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del usuario que aprobó el horario',
    nullable: true,
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  aprobadoPorId?: string | null;

  @ApiProperty({
    description: 'Estado actual del horario',
    enum: estado_horario,
    example: estado_horario.BORRADOR,
  })
  estado: estado_horario;

  @ApiProperty({
    description: 'Fecha de creación del horario',
  })
  fechaCreacion: Date;

  @ApiPropertyOptional({
    description: 'Fecha en la que fue publicado el horario',
    nullable: true,
  })
  fechaPublicacion?: Date | null;

  @ApiProperty({
    description: 'Fecha de última modificación del horario',
  })
  fechaModificacion: Date;

  @ApiPropertyOptional({
    description: 'Detalle de la sección asociada al horario',
    type: () => SeccionGradoAnioEntity,
  })
  seccionGradoAnio?: SeccionGradoAnioEntity;

  constructor(partial?: Partial<HorarioEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a HorarioEntity
   */
  static fromPrisma(record: PrismaHorarioWithRelations): HorarioEntity {
    return new HorarioEntity({
      id: record.id,
      seccionGradoAnioId: record.seccion_grado_anio_id,
      aprobadoPorId: record.aprobado_por_id,
      estado: record.estado,
      fechaCreacion: record.fecha_creacion,
      fechaPublicacion: record.fecha_publicacion,
      fechaModificacion: record.fecha_modificacion,
      seccionGradoAnio: record.seccion_grado_anio
        ? SeccionGradoAnioEntity.fromPrisma(record.seccion_grado_anio)
        : undefined,
    });
  }
}
