import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ArrayMinSize,
  ArrayUnique,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { DatosRegistroComponenteCurricular } from '../../dominio/componente-curricular.types.js';

/** Letras, números, guion y guion bajo: el código se usa como identificador interno. */
const PATRON_CODIGO = /^[A-Za-z0-9_-]+$/;

/** Quita los espacios sobrantes de los textos que llegan como cadena. */
const recortarTexto = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateComponenteCurricularDto implements DatosRegistroComponenteCurricular {
  @ApiProperty({
    description: 'Año escolar de la configuración académica',
    example: '123e4567-e89b-42d3-a456-426614174000',
  })
  @IsUUID('all', { message: 'El año escolar debe ser un UUID válido' })
  anioEscolarId!: string;

  @ApiProperty({
    description: 'Nombre del componente curricular',
    maxLength: 100,
    example: 'Robótica y Automatización',
  })
  @Transform(recortarTexto)
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(100, { message: 'El nombre no puede exceder los 100 caracteres' })
  nombre!: string;

  @ApiProperty({
    description:
      'Código interno único del componente curricular (letras, números, guion y guion bajo)',
    maxLength: 30,
    example: 'ROB-01',
  })
  @Transform(recortarTexto)
  @IsString({ message: 'El código debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El código interno es obligatorio' })
  @MaxLength(30, { message: 'El código no puede exceder los 30 caracteres' })
  @Matches(PATRON_CODIGO, {
    message: 'El código solo puede contener letras, números, guion (-) y guion bajo (_)',
  })
  codigo!: string;

  @ApiProperty({
    description: 'Identificadores de los grados en los que se ofrece el componente',
    type: [String],
    example: ['123e4567-e89b-42d3-a456-426614174000'],
  })
  @IsArray({ message: 'Los grados deben enviarse como una lista' })
  @ArrayMinSize(1, { message: 'Debe seleccionar al menos un grado' })
  @ArrayUnique({ message: 'No se puede repetir un grado' })
  @IsUUID('all', { each: true, message: 'Cada grado debe ser un UUID válido' })
  gradoIds!: string[];

  @ApiPropertyOptional({
    description: 'Identificador (UUID) del área curricular del MINEDU asociada; es opcional',
    example: '123e4567-e89b-42d3-a456-426614174000',
    nullable: true,
  })
  @IsOptional()
  @IsUUID('all', { message: 'El área curricular debe ser un UUID válido' })
  areaCurricularId?: string | null;

  @ApiPropertyOptional({
    description: 'Descripción detallada del componente curricular',
    example: 'Diseño de soluciones tecnológicas y pensamiento computacional',
    nullable: true,
  })
  @IsOptional()
  @IsString({ message: 'La descripción debe ser una cadena de texto' })
  descripcion?: string | null;

  @ApiProperty({
    description: 'Horas pedagógicas semanales obligatorias (entero mayor a 0)',
    minimum: 1,
    example: 4,
  })
  @Type(() => Number)
  @IsInt({ message: 'Las horas semanales deben ser un número entero' })
  @Min(1, { message: 'Las horas semanales deben ser mayores a 0' })
  horasSemanas!: number;
}
