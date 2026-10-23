import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Max, Min } from 'class-validator';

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
}
