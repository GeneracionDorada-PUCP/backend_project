import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  politica_promocion as PrismaPoliticaPromocion,
  estado_politica,
} from '@prisma/client';

/**
 * @description Entidad de dominio que representa una política de promoción
 */
export class PoliticaPromocionEntity {
  @ApiProperty({
    description: 'Identificador único de la política de promoción (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({
    description: 'Nombre de la política de promoción',
    example: 'Norma Técnica de Evaluación 2026',
  })
  nombre: string;

  @ApiProperty({
    description: 'Versión de la política de promoción',
    example: 'v1.0',
  })
  version: string;

  @ApiProperty({
    description: 'Fecha de inicio de vigencia',
    example: '2026-03-01T00:00:00.000Z',
  })
  fechaVigenciaInicio: Date;

  @ApiPropertyOptional({
    description: 'Fecha de fin de vigencia',
    example: '2026-12-31T00:00:00.000Z',
    nullable: true,
  })
  fechaVigenciaFin?: Date | null;

  @ApiPropertyOptional({
    description: 'Fuente normativa o documento legal de referencia',
    example: 'RVM N° 094-2020-MINEDU',
    nullable: true,
  })
  fuenteNormativa?: string | null;

  @ApiProperty({
    description: 'Estado de vigencia de la política',
    enum: estado_politica,
    example: estado_politica.VIGENTE,
  })
  estado: estado_politica;

  constructor(partial?: Partial<PoliticaPromocionEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro devuelto por Prisma a la entidad PoliticaPromocionEntity
   */
  static fromPrisma(record: PrismaPoliticaPromocion): PoliticaPromocionEntity {
    return new PoliticaPromocionEntity({
      id: record.id,
      nombre: record.nombre,
      version: record.version,
      fechaVigenciaInicio: record.fecha_vigencia_inicio,
      fechaVigenciaFin: record.fecha_vigencia_fin,
      fuenteNormativa: record.fuente_normativa,
      estado: record.estado,
    });
  }
}
