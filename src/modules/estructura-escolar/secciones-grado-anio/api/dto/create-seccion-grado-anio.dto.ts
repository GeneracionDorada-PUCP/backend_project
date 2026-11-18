import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { DatosRegistroSeccionGradoAnio } from '../../dominio/seccion-grado-anio.types.js';

/**
 * @description DTO para registro de una nueva sección en un grado y año escolar determinado
 */
export class CreateSeccionGradoAnioDto implements DatosRegistroSeccionGradoAnio {
  @ApiProperty({
    description: 'Nombre o identificador de la sección (ej. "A", "B", "Única")',
    example: 'A',
    maxLength: 100,
  })
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(100, { message: 'El nombre no puede exceder los 100 caracteres' })
  nombre!: string;

  @ApiProperty({
    description: 'Aforo máximo de estudiantes en la sección (debe ser mayor a 0)',
    example: 30,
    minimum: 1,
  })
  @IsInt({ message: 'El aforo debe ser un número entero' })
  @Min(1, { message: 'El aforo mínimo es 1' })
  aforo!: number;

  @ApiProperty({
    description: 'Identificador único (UUID) del grado escolar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El gradoId es obligatorio' })
  @IsUUID('4', { message: 'El gradoId debe ser un UUID v4 válido' })
  gradoId!: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del año escolar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El anioEscolarId es obligatorio' })
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId!: string;

  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del docente asignado como tutor de la sección',
    example: '123e4567-e89b-12d3-a456-426614174000',
    nullable: true,
  })
  @IsOptional()
  @IsUUID('4', { message: 'El tutorDocenteId debe ser un UUID v4 válido' })
  tutorDocenteId?: string | null;

  @ApiPropertyOptional({
    description: 'Alias legado para tutorDocenteId',
    nullable: true,
  })
  @IsOptional()
  @IsUUID('4', { message: 'El docenteTutorId debe ser un UUID v4 válido' })
  docenteTutorId?: string | null;

  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del espacio que es el aula base de la sección. Debe estar activo, tener capacidad suficiente para el aforo y no ser aula base de otra sección del mismo año',
    example: '123e4567-e89b-12d3-a456-426614174000',
    nullable: true,
  })
  @IsOptional()
  @IsUUID('4', { message: 'El espacioId debe ser un UUID v4 válido' })
  espacioId?: string | null;
}
