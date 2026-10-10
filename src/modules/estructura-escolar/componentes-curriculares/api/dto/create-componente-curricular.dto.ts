import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { DatosRegistroComponenteCurricular } from '../../dominio/componente-curricular.types.js';

export class CreateComponenteCurricularDto
  implements DatosRegistroComponenteCurricular
{
  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del área curricular asociada (camelCase)',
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
    description: 'Nombre del componente curricular',
    maxLength: 100,
    example: 'Álgebra y Trigonometría',
  })
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(100, { message: 'El nombre no puede exceder los 100 caracteres' })
  nombre!: string;

  @ApiProperty({
    description: 'Código del componente curricular',
    maxLength: 30,
    example: 'MAT-ALG',
  })
  @IsString({ message: 'El código debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El código es obligatorio' })
  @MaxLength(30, { message: 'El código no puede exceder los 30 caracteres' })
  codigo!: string;

  @ApiPropertyOptional({
    description:
      'Horas pedagógicas semanales (debe ser mayor a 0, camelCase)',
    minimum: 1,
    example: 4,
  })
  @ValidateIf(
    (o) => o.horas_semanas === undefined || o.horasSemanas !== undefined,
  )
  @IsNotEmpty({ message: 'Las horas semanales son obligatorias' })
  @IsInt({ message: 'Las horas semanales deben ser un número entero' })
  @Min(1, { message: 'Las horas semanales deben ser mayores a 0' })
  horasSemanas?: number;

  @ApiPropertyOptional({
    description: 'Alias en snake_case para horas semanales',
    minimum: 1,
    example: 4,
  })
  @ValidateIf(
    (o) => o.horasSemanas === undefined || o.horas_semanas !== undefined,
  )
  @IsNotEmpty({ message: 'Las horas semanales son obligatorias' })
  @IsInt({ message: 'Las horas semanales deben ser un número entero' })
  @Min(1, { message: 'Las horas semanales deben ser mayores a 0' })
  horas_semanas?: number;

  @ApiPropertyOptional({
    description: 'Descripción detallada del componente curricular',
    example: 'Estudio de estructuras algebraicas y razones trigonométricas',
  })
  @IsOptional()
  @IsString({ message: 'La descripción debe ser una cadena de texto' })
  descripcion?: string;
}
