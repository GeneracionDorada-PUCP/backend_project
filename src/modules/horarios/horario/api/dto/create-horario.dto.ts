import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import {
  DatosRegistroHorario,
  estado_horario,
} from '../../dominio/horario.types.js';

export class CreateHorarioDto implements DatosRegistroHorario {
  @ApiPropertyOptional({
    description: 'Identificador único (UUID) de la sección grado año (camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.seccion_grado_anio_id || o.seccionGradoAnioId !== undefined)
  @IsNotEmpty({ message: 'El seccionGradoAnioId es obligatorio' })
  @IsUUID('4', { message: 'El seccionGradoAnioId debe ser un UUID v4 válido' })
  seccionGradoAnioId?: string;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para seccionGradoAnioId',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.seccionGradoAnioId || o.seccion_grado_anio_id !== undefined)
  @IsNotEmpty({ message: 'El seccion_grado_anio_id es obligatorio' })
  @IsUUID('4', { message: 'El seccion_grado_anio_id debe ser un UUID v4 válido' })
  seccion_grado_anio_id?: string;

  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del usuario que aprueba el horario (camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El aprobadoPorId debe ser un UUID v4 válido' })
  aprobadoPorId?: string | null;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para aprobadoPorId',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El aprobado_por_id debe ser un UUID v4 válido' })
  aprobado_por_id?: string | null;

  @ApiPropertyOptional({
    description: 'Estado inicial del horario (BORRADOR o PUBLICADO)',
    enum: estado_horario,
    default: estado_horario.BORRADOR,
  })
  @IsOptional()
  @IsEnum(estado_horario, {
    message: 'El estado debe ser BORRADOR o PUBLICADO',
  })
  estado?: estado_horario;

  @ApiPropertyOptional({
    description: 'Fecha de publicación del horario en formato ISO (camelCase)',
    example: '2026-03-01T08:00:00.000Z',
  })
  @IsOptional()
  @IsDateString({}, { message: 'fechaPublicacion debe tener formato de fecha válido' })
  fechaPublicacion?: string | null;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para fechaPublicacion',
    example: '2026-03-01T08:00:00.000Z',
  })
  @IsOptional()
  @IsDateString({}, { message: 'fecha_publicacion debe tener formato de fecha válido' })
  fecha_publicacion?: string | null;
}
