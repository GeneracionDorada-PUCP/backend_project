import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  MaxLength,
  IsDateString,
  IsEnum,
} from 'class-validator';
import {
  DatosRegistroPoliticaPromocion,
  estado_politica,
} from '../../dominio/politica-promocion.types.js';

export class CreatePoliticaPromocionDto
  implements DatosRegistroPoliticaPromocion
{
  @ApiProperty({
    description: 'Nombre de la política de promoción',
    example: 'Norma Técnica de Evaluación 2026',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiProperty({
    description: 'Versión de la política',
    example: 'v1.0',
    maxLength: 20,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  version: string;

  @ApiProperty({
    description: 'Fecha de inicio de vigencia (formato YYYY-MM-DD o ISO)',
    example: '2026-03-01',
  })
  @IsDateString()
  @IsNotEmpty()
  fechaVigenciaInicio: string;

  @ApiPropertyOptional({
    description: 'Fecha de fin de vigencia (formato YYYY-MM-DD o ISO)',
    example: '2026-12-31',
  })
  @IsDateString()
  @IsOptional()
  fechaVigenciaFin?: string;

  @ApiPropertyOptional({
    description: 'Fuente normativa o documento legal de referencia',
    example: 'RVM N° 094-2020-MINEDU',
    maxLength: 200,
  })
  @IsString()
  @IsOptional()
  @MaxLength(200)
  fuenteNormativa?: string;

  @ApiPropertyOptional({
    description: 'Estado de vigencia de la política',
    enum: estado_politica,
    default: estado_politica.VIGENTE,
  })
  @IsEnum(estado_politica)
  @IsOptional()
  estado?: estado_politica;
}
