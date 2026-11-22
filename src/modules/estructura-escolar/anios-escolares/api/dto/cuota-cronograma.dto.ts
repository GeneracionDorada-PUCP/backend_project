import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsString,
  IsNotEmpty,
  IsDateString,
  Matches,
  Min,
} from 'class-validator';

/**
 * @description Datos de una cuota del cronograma de pensiones.
 */
export class CuotaCronogramaDto {
  @ApiProperty({ description: 'Número de cuota (empieza en 1)', example: 1 })
  @IsInt({ message: 'numero_cuota debe ser un entero' })
  @Min(1, { message: 'numero_cuota debe ser mayor o igual a 1' })
  numero_cuota: number;

  @ApiProperty({ description: 'Concepto de la cuota', example: 'Pensión Marzo 2028' })
  @IsString()
  @IsNotEmpty({ message: 'concepto no puede estar vacío' })
  concepto: string;

  @ApiProperty({ description: 'Fecha de vencimiento (YYYY-MM-DD)', example: '2028-03-27' })
  @IsDateString({}, { message: 'fecha_vencimiento debe tener formato YYYY-MM-DD' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fecha_vencimiento debe tener formato YYYY-MM-DD',
  })
  fecha_vencimiento: string;
}
