import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  periodo_academico as PrismaPeriodoAcademico,
  anio_escolar as PrismaAnioEscolar,
} from '@prisma/client';
import { estado_periodo } from './periodo-academico.types.js';
import { AnioEscolarEntity } from '../../anios-escolares/dominio/anio-escolar.entity.js';

export type PrismaPeriodoAcademicoWithRelations = PrismaPeriodoAcademico & {
  anio_escolar?: PrismaAnioEscolar | null;
};

/**
 * @description Entidad de dominio que representa un periodo académico
 */
export class PeriodoAcademicoEntity {
  @ApiProperty({
    description: 'Identificador único del periodo académico (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador único del año escolar (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  anioEscolarId: string;

  @ApiProperty({
    description: 'Fecha de inicio del periodo académico',
    example: '2026-03-01T00:00:00.000Z',
  })
  fechaInicio: Date;

  @ApiProperty({
    description: 'Fecha de culminación del periodo académico',
    example: '2026-05-15T00:00:00.000Z',
  })
  fechaFin: Date;

  @ApiProperty({
    description:
      'Número correlativo de orden del periodo académico (ej. 1, 2, 3, 4)',
    example: 1,
  })
  orden: number;

  @ApiProperty({
    description: 'Estado del periodo académico',
    enum: estado_periodo,
    example: estado_periodo.POR_ABRIR,
  })
  estado: estado_periodo;

  @ApiPropertyOptional({
    description: 'Fecha y hora de cierre del periodo académico',
    nullable: true,
  })
  fechaCierre?: Date | null;

  @ApiPropertyOptional({
    description: 'Año escolar al que pertenece el periodo académico',
    type: () => AnioEscolarEntity,
  })
  anioEscolar?: AnioEscolarEntity;

  constructor(partial?: Partial<PeriodoAcademicoEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a PeriodoAcademicoEntity
   */
  static fromPrisma(
    record: PrismaPeriodoAcademicoWithRelations,
  ): PeriodoAcademicoEntity {
    return new PeriodoAcademicoEntity({
      id: record.id,
      anioEscolarId: record.anio_escolar_id,
      fechaInicio: record.fecha_inicio,
      fechaFin: record.fecha_fin,
      orden: record.orden,
      estado: record.estado,
      fechaCierre: record.fecha_cierre,
      anioEscolar: record.anio_escolar
        ? AnioEscolarEntity.fromPrisma(record.anio_escolar)
        : undefined,
    });
  }
}
