import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { DatosRegistroCompetencia } from '../../dominio/competencia.types.js';

export class CreateCompetenciaDto implements DatosRegistroCompetencia {
  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del área curricular asociada',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.area_curricular_id || o.areaCurricularId !== undefined)
  @IsNotEmpty({ message: 'El areaCurricularId es obligatorio' })
  @IsUUID('4', { message: 'El areaCurricularId debe ser un UUID v4 válido' })
  areaCurricularId?: string;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para compatibilidad',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.areaCurricularId || o.area_curricular_id !== undefined)
  @IsNotEmpty({ message: 'El area_curricular_id es obligatorio' })
  @IsUUID('4', { message: 'El area_curricular_id debe ser un UUID v4 válido' })
  area_curricular_id?: string;

  @ApiProperty({
    description: 'Nombre de la competencia',
    maxLength: 255,
    example: 'Resuelve problemas de cantidad',
  })
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(255, { message: 'El nombre no puede exceder los 255 caracteres' })
  nombre!: string;

  @ApiPropertyOptional({
    description: 'Descripción detallada de la competencia',
    example: 'Consiste en que el estudiante plantee y resuelva problemas de cantidad...',
  })
  @IsOptional()
  @IsString({ message: 'La descripción debe ser una cadena de texto' })
  descripcion?: string;

  @ApiProperty({
    description: 'Ciclo educativo al que aplica la competencia (ej. "VI", "VII")',
    maxLength: 30,
    example: 'VI',
  })
  @IsString({ message: 'El ciclo debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El ciclo es obligatorio' })
  @MaxLength(30, { message: 'El ciclo no puede exceder los 30 caracteres' })
  ciclo!: string;
}
