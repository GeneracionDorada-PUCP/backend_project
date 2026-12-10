import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DatosRegistroEntregable, estado_entregable } from '../../dominio/entregable.types.js';

export class CreateEntregableDto implements DatosRegistroEntregable {
  @ApiPropertyOptional({
    description: 'Identificador único (UUID) de la asignación de curso (camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.asignacion_curso_id || o.asignacionCursoId !== undefined)
  @IsNotEmpty({ message: 'El asignacionCursoId es obligatorio' })
  @IsUUID('4', { message: 'El asignacionCursoId debe ser un UUID v4 válido' })
  asignacionCursoId?: string;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para asignacionCursoId',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.asignacionCursoId || o.asignacion_curso_id !== undefined)
  @IsNotEmpty({ message: 'El asignacion_curso_id es obligatorio' })
  @IsUUID('4', { message: 'El asignacion_curso_id debe ser un UUID v4 válido' })
  asignacion_curso_id?: string;

  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del periodo académico (camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.periodo_academico_id || o.periodoAcademicoId !== undefined)
  @IsNotEmpty({ message: 'El periodoAcademicoId es obligatorio' })
  @IsUUID('4', { message: 'El periodoAcademicoId debe ser un UUID v4 válido' })
  periodoAcademicoId?: string;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para periodoAcademicoId',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ValidateIf((o) => !o.periodoAcademicoId || o.periodo_academico_id !== undefined)
  @IsNotEmpty({ message: 'El periodo_academico_id es obligatorio' })
  @IsUUID('4', { message: 'El periodo_academico_id debe ser un UUID v4 válido' })
  periodo_academico_id?: string;

  @ApiPropertyOptional({
    description: 'Identificador único (UUID) de la competencia curricular (opcional, camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El competenciaId debe ser un UUID v4 válido' })
  competenciaId?: string | null;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para competenciaId (opcional)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El competencia_id debe ser un UUID v4 válido' })
  competencia_id?: string | null;

  @ApiPropertyOptional({
    description:
      'Competencias curriculares que evalúa el entregable, sin repetir; la primera es la principal. ' +
      'Una lista vacía quita todas las asociaciones.',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsOptional()
  @IsArray({ message: 'competenciasIds debe ser una lista' })
  @ArrayUnique({ message: 'competenciasIds no debe tener competencias repetidas' })
  @IsUUID('4', { each: true, message: 'Cada competencia debe ser un UUID v4 válido' })
  competenciasIds?: string[];

  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del entregable padre si es un sub-entregable (opcional, camelCase)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El entregablePadreId debe ser un UUID v4 válido' })
  entregablePadreId?: string | null;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para entregablePadreId (opcional)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El entregable_padre_id debe ser un UUID v4 válido' })
  entregable_padre_id?: string | null;

  @ApiProperty({
    description: 'Título o nombre del entregable',
    maxLength: 150,
    example: 'Proyecto Final de Ciencias',
  })
  @IsString({ message: 'El título debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El título es obligatorio' })
  @MaxLength(150, { message: 'El título no puede exceder 150 caracteres' })
  titulo: string;

  @ApiProperty({
    description: 'Descripción detallada o consigna de la actividad',
    example: 'Elaborar un informe en formato PDF con la metodología y conclusiones.',
  })
  @IsNotEmpty({ message: 'La descripción es obligatoria' })
  @IsString({ message: 'La descripción debe ser una cadena de texto' })
  descripcion: string;

  @ApiPropertyOptional({
    description: 'Fecha y hora límite de entrega en formato ISO (opcional, camelCase)',
    example: '2026-06-30T23:59:59.000Z',
  })
  @IsOptional()
  @IsDateString({}, { message: 'fechaLimite debe tener un formato de fecha válido' })
  fechaLimite?: string | null;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para fechaLimite (opcional)',
    example: '2026-06-30T23:59:59.000Z',
  })
  @IsOptional()
  @IsDateString({}, { message: 'fecha_limite debe tener un formato de fecha válido' })
  fecha_limite?: string | null;

  @ApiPropertyOptional({
    description: 'Peso relativo del entregable en el componente (entre 0 y 100, camelCase)',
    example: 30,
  })
  @ValidateIf((o) => o.peso_componente === undefined || o.pesoComponente !== undefined)
  @IsNotEmpty({ message: 'El pesoComponente es obligatorio' })
  @Type(() => Number)
  @IsNumber({}, { message: 'El pesoComponente debe ser un número' })
  @IsInt({ message: 'El pesoComponente debe ser un número entero' })
  @Min(0, { message: 'El pesoComponente no puede ser menor a 0' })
  @Max(100, { message: 'El pesoComponente no puede ser mayor a 100' })
  pesoComponente: number;

  @ApiPropertyOptional({
    description: 'Alias legado en snake_case para pesoComponente',
    example: 30,
  })
  @ValidateIf((o) => o.pesoComponente === undefined || o.peso_componente !== undefined)
  @IsNotEmpty({ message: 'El peso_componente es obligatorio' })
  @Type(() => Number)
  @IsNumber({}, { message: 'El peso_componente debe ser un número' })
  @IsInt({ message: 'El peso_componente debe ser un número entero' })
  @Min(0, { message: 'El peso_componente no puede ser menor a 0' })
  @Max(100, { message: 'El peso_componente no puede ser mayor a 100' })
  peso_componente?: number;

  @ApiPropertyOptional({
    description: 'Estado inicial del entregable',
    enum: estado_entregable,
    default: estado_entregable.BORRADOR,
  })
  @IsOptional()
  @IsEnum(estado_entregable, {
    message: 'El estado debe ser BORRADOR, HABILITADO o CERRADO',
  })
  estado?: estado_entregable;
}
