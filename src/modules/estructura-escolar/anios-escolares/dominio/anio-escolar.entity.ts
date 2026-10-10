import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  anio_escolar as PrismaAnioEscolar,
  institucion as PrismaInstitucion,
  politica_promocion as PrismaPoliticaPromocion,
} from '@prisma/client';
import {
  estado_anio_escolar,
  modalidad_periodo,
} from './anio-escolar.types.js';
import { InstitucionEntity } from '../../instituciones/dominio/institucion.entity.js';
import { PoliticaPromocionEntity } from '../../politicas-promocion/dominio/politica-promocion.entity.js';

export type PrismaAnioEscolarWithRelations = PrismaAnioEscolar & {
  institucion?: PrismaInstitucion;
  politica_promocion?: PrismaPoliticaPromocion;
};

/**
 * @description Entidad de dominio que representa un año escolar
 */
export class AnioEscolarEntity {
  @ApiProperty({
    description: 'Identificador único del año escolar (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Identificador UUID de la institución educativa',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  institucionId: string;

  @ApiProperty({
    description: 'Identificador UUID de la política de promoción asignada',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  politicaPromocionId: string;

  @ApiProperty({
    description: 'Año calendario lectivo',
    example: 2026,
  })
  anio: number;

  @ApiProperty({
    description: 'Fecha de inicio del año escolar',
    example: '2026-03-01T00:00:00.000Z',
  })
  fechaInicio: Date;

  @ApiProperty({
    description: 'Fecha de culminación del año escolar',
    example: '2026-12-20T00:00:00.000Z',
  })
  fechaFin: Date;

  @ApiProperty({
    description: 'Estado actual del año escolar',
    enum: estado_anio_escolar,
    example: estado_anio_escolar.POR_ABRIR,
  })
  activo: estado_anio_escolar;

  @ApiProperty({
    description: 'Modalidad de periodos del año escolar',
    enum: modalidad_periodo,
    example: modalidad_periodo.BIMESTRE,
  })
  numPeriodos: modalidad_periodo;

  @ApiPropertyOptional({
    description: 'Datos de la institución educativa asociada',
    type: () => InstitucionEntity,
  })
  institucion?: InstitucionEntity;

  @ApiPropertyOptional({
    description: 'Datos de la política de promoción asociada',
    type: () => PoliticaPromocionEntity,
  })
  politicaPromocion?: PoliticaPromocionEntity;

  constructor(partial?: Partial<AnioEscolarEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma (con relaciones opcionales) a AnioEscolarEntity
   */
  static fromPrisma(record: PrismaAnioEscolarWithRelations): AnioEscolarEntity {
    return new AnioEscolarEntity({
      id: record.id,
      institucionId: record.institucion_id,
      politicaPromocionId: record.politica_promocion_id,
      anio: record.anio,
      fechaInicio: record.fecha_inicio,
      fechaFin: record.fecha_fin,
      activo: record.activo,
      numPeriodos: record.num_periodos,
      institucion: record.institucion
        ? InstitucionEntity.fromPrisma(record.institucion)
        : undefined,
      politicaPromocion: record.politica_promocion
        ? PoliticaPromocionEntity.fromPrisma(record.politica_promocion)
        : undefined,
    });
  }
}
