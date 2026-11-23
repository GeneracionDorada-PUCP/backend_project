import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { LONGITUD_MAXIMA_MOTIVO_DESCUENTO } from '../../matriculas.constants.js';

/**
 * @description Nuevo porcentaje de descuento de una matrícula (AD-H04)
 */
export class UpdateDescuentoMatriculaDto {
  @ApiProperty({ description: 'Porcentaje de descuento entre 0 y 100', example: 15 })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El porcentaje de descuento debe ser un número con hasta 2 decimales' },
  )
  @Min(0, { message: 'El porcentaje de descuento no puede ser negativo' })
  @Max(100, { message: 'El porcentaje de descuento no puede ser mayor a 100' })
  porcentajeDescuento: number;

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
