import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  LONGITUD_MAXIMA_DESCRIPCION_COBRO,
  LONGITUD_MAXIMA_NOMBRE_COBRO,
  LONGITUD_MINIMA_NOMBRE_COBRO,
  MONTO_MAXIMO_COBRO,
} from '../../cobros-adicionales.constants.js';

/** Quita los espacios de los extremos de un texto. */
const recortar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * @description Datos para registrar y publicar un cobro adicional por actividades (AD-H11)
 */
export class CreateCobroAdicionalDto {
  @ApiProperty({ description: 'Año escolar del cobro (UUID)' })
  @IsUUID('all', { message: 'Seleccione un año escolar válido' })
  anioEscolarId: string;

  @ApiProperty({ example: 'Paseo de integración' })
  @Transform(recortar)
  @IsString({ message: 'Ingrese el título del cobro' })
  @MinLength(LONGITUD_MINIMA_NOMBRE_COBRO, {
    message: `El título debe tener al menos ${LONGITUD_MINIMA_NOMBRE_COBRO} caracteres`,
  })
  @MaxLength(LONGITUD_MAXIMA_NOMBRE_COBRO, {
    message: `El título no debe superar los ${LONGITUD_MAXIMA_NOMBRE_COBRO} caracteres`,
  })
  nombre: string;

  @ApiPropertyOptional({ example: 'Visita al Parque de las Leyendas con movilidad incluida' })
  @IsOptional()
  @Transform(recortar)
  @IsString({ message: 'La descripción debe ser texto' })
  @MaxLength(LONGITUD_MAXIMA_DESCRIPCION_COBRO, {
    message: `La descripción no debe superar los ${LONGITUD_MAXIMA_DESCRIPCION_COBRO} caracteres`,
  })
  descripcion?: string;

  @ApiProperty({ example: 35.5 })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto debe tener hasta 2 decimales' })
  @Min(0.01, { message: 'El monto debe ser mayor a cero' })
  @Max(MONTO_MAXIMO_COBRO, { message: 'El monto es demasiado alto' })
  monto: number;

  @ApiPropertyOptional({ description: 'Desde cuándo se puede pagar; por defecto, hoy' })
  @IsOptional()
  @IsDateString({}, { message: 'Ingrese una fecha de inicio válida' })
  fechaInicioPago?: string;

  @ApiProperty({ example: '2026-11-30' })
  @IsDateString({}, { message: 'Ingrese una fecha límite válida' })
  fechaLimitePago: string;

  @ApiProperty({ type: [String], description: 'Secciones a las que se asigna el cobro' })
  @IsArray({ message: 'Seleccione al menos una sección' })
  @ArrayMinSize(1, { message: 'Seleccione al menos una sección' })
  @IsUUID('all', { each: true, message: 'Alguna de las secciones no es válida' })
  seccionIds: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Matrículas deseleccionadas que no recibirán el cobro',
  })
  @IsOptional()
  @IsArray({ message: 'Las exclusiones deben ser una lista' })
  @IsUUID('all', { each: true, message: 'Alguno de los alumnos excluidos no es válido' })
  matriculasExcluidas?: string[];
}
