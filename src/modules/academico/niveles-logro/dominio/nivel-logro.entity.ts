import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  condicion_nivel_logro,
  nivel_logro as PrismaNivelLogro,
} from '@prisma/client';

/**
 * @description Nivel de logro oficial del MINEDU (AD, A, B, C). Es un dato maestro precargado:
 * las instituciones no lo modifican, solo definen qué rango de notas le corresponde a cada uno.
 */
export class NivelLogroEntity {
  @ApiProperty({
    description: 'Identificador único del nivel de logro (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: string;

  @ApiProperty({ description: 'Nombre corto del nivel', example: 'AD' })
  nombre: string;

  @ApiProperty({
    description:
      'Valor numérico interno para promediar (C = 1, B = 2, A = 3, AD = 4)',
    example: 4,
  })
  valorOrdinal: number;

  @ApiProperty({
    description: 'Posición en la que se muestra el nivel (de mayor a menor logro)',
    example: 1,
  })
  orden: number;

  @ApiProperty({
    description: 'Nota mínima sugerida para el nivel en escala vigesimal',
    example: 18,
  })
  desde: number;

  @ApiProperty({
    description: 'Nota máxima sugerida para el nivel en escala vigesimal',
    example: 20,
  })
  hasta: number;

  @ApiPropertyOptional({
    description: 'Significado pedagógico del nivel según el MINEDU',
    nullable: true,
  })
  descripcion?: string | null;

  @ApiProperty({
    description: 'Condición académica que implica el nivel',
    enum: condicion_nivel_logro,
    example: condicion_nivel_logro.APROBADO,
  })
  condicion: condicion_nivel_logro;

  constructor(partial?: Partial<NivelLogroEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro Prisma a NivelLogroEntity
   */
  static fromPrisma(record: PrismaNivelLogro): NivelLogroEntity {
    return new NivelLogroEntity({
      id: record.id,
      nombre: record.nombre,
      valorOrdinal: record.valor_ordinal,
      orden: record.orden,
      desde: Number(record.desde),
      hasta: Number(record.hasta),
      descripcion: record.descripcion,
      condicion: record.condicion,
    });
  }
}
