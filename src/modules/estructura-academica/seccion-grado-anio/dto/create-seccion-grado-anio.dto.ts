import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description DTO para registro de una nueva sección en un grado y año escolar determinado
 */
export class CreateSeccionGradoAnioDto {
  @ApiProperty({
    description: 'Nombre o identificador de la sección (ej. "A", "B", "Única")',
    example: 'A',
    maxLength: 30,
  })
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(30, { message: 'El nombre no puede exceder los 30 caracteres' })
  nombre!: string;

  @ApiProperty({
    description: 'Aforo máximo de estudiantes en la sección',
    example: 30,
    minimum: 1,
  })
  @IsInt({ message: 'El aforo debe ser un número entero' })
  @Min(1, { message: 'El aforo mínimo es 1' })
  aforo!: number;

  @ApiProperty({
    description: 'Identificador único (UUID) del grado escolar',
    example: 'b2c3d4e5-2345-6789-0abc-def123456789',
  })
  @IsNotEmpty({ message: 'El gradoId es obligatorio' })
  @IsUUID('4', { message: 'El gradoId debe ser un UUID v4 válido' })
  gradoId!: string;

  @ApiProperty({
    description: 'Identificador único (UUID) del año escolar',
    example: 'a1b2c3d4-1234-5678-9abc-def012345678',
  })
  @IsNotEmpty({ message: 'El anioEscolarId es obligatorio' })
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId!: string;

  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del docente asignado como tutor de la sección',
    example: 'c3d4e5f6-3456-7890-1abc-def234567890',
    nullable: true,
  })
  @IsOptional()
  @IsUUID('4', { message: 'El docenteTutorId debe ser un UUID v4 válido' })
  docenteTutorId?: string | null;
}
