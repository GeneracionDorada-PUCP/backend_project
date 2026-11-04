
import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * @description Datos de una cuota del cronograma de pensiones.
 */
export class CuotaFinancieraDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  numeroCuota: number;

  @ApiProperty({ example: 'Pensión Marzo 2027' })
  @IsString()
  @IsNotEmpty()
  concepto: string;

  @ApiProperty({ example: '2027-03-27', format: 'date' })
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaVencimiento: string;
}

/**
 * @description Datos para registrar o actualizar la configuración
 * financiera de un año escolar.
 */
export class GuardarConfiguracionFinancieraDto {
  @ApiProperty({ example: 600 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  montoMatricula: number;

  @ApiProperty({ example: 650 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  montoPension: number;

  @ApiProperty({ example: 10, minimum: 1, maximum: 12 })
  @IsInt()
  @Min(1)
  @Max(12)
  numeroPensiones: number;

  @ApiProperty({ example: true })
  @IsBoolean()
  aplicaMora: boolean;

  @ApiProperty({
    description: 'Porcentaje de mora mensual',
    example: 5,
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  porcentajeMora: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(0)
  diasGracia: number;

  @ApiProperty({ type: [CuotaFinancieraDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CuotaFinancieraDto)
  cronograma: CuotaFinancieraDto[];
}
