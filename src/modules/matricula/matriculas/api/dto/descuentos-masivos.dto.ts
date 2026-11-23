import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { LONGITUD_MAXIMA_MOTIVO_DESCUENTO } from '../../matriculas.constants.js';

export class ItemDescuentoMasivoDto {
  @ApiPropertyOptional({ description: 'ID de la matrícula (snake_case)' })
  @IsOptional()
  @IsUUID('all', { message: 'matricula_id debe ser un UUID válido' })
  matricula_id?: string;

  @ApiPropertyOptional({ description: 'ID de la matrícula (camelCase)' })
  @IsOptional()
  @IsUUID('all', { message: 'matriculaId debe ser un UUID válido' })
  matriculaId?: string;

  @ApiPropertyOptional({ description: 'Porcentaje de descuento 0-100 (snake_case)', example: 15 })
  @IsOptional()
  @IsNumber({}, { message: 'porcentaje_descuento debe ser un número' })
  @Min(0, { message: 'El descuento no puede ser menor a 0' })
  @Max(100, { message: 'El descuento no puede ser mayor a 100' })
  porcentaje_descuento?: number;

  @ApiPropertyOptional({ description: 'Porcentaje de descuento 0-100 (camelCase)', example: 15 })
  @IsOptional()
  @IsNumber({}, { message: 'porcentajeDescuento debe ser un número' })
  @Min(0, { message: 'El descuento no puede ser menor a 0' })
  @Max(100, { message: 'El descuento no puede ser mayor a 100' })
  porcentajeDescuento?: number;

  @ApiPropertyOptional({
    description: 'Motivo del descuento, visible para el apoderado',
    example: 'Beca por rendimiento académico',
  })
  @IsOptional()
  @IsString({ message: 'El motivo del descuento debe ser texto' })
  @MaxLength(LONGITUD_MAXIMA_MOTIVO_DESCUENTO, {
    message: `El motivo del descuento no debe superar los ${LONGITUD_MAXIMA_MOTIVO_DESCUENTO} caracteres`,
  })
  motivoDescuento?: string;
}

export class DescuentosMasivosDto {
  @ApiProperty({ type: [ItemDescuentoMasivoDto], description: 'Lista de descuentos a actualizar' })
  @IsArray({ message: 'items debe ser un arreglo' })
  @ArrayNotEmpty({ message: 'Debe incluir al menos un elemento para actualizar' })
  @ValidateNested({ each: true })
  @Type(() => ItemDescuentoMasivoDto)
  items: ItemDescuentoMasivoDto[];
}
