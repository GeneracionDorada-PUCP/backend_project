import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsDateString,
  IsEnum,
  IsBoolean,
  IsNumber,
  IsArray,
  ArrayMinSize,
  ValidateNested,
  Min,
  Max,
  IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';
import { modalidad_periodo } from '../../dominio/anio-escolar.types.js';
import { CuotaCronogramaDto } from './cuota-cronograma.dto.js';

/**
 * @description Payload para crear un nuevo año escolar junto con su
 * configuración financiera (pensiones y cronograma). Solo para Director.
 *
 * El campo `activo` siempre se fija en POR_ABRIR y `institucion_id` /
 * `politica_promocion_id` se resuelven automáticamente en el servicio.
 */
export class CreateAnioEscolarCompletoDto {
  // ─── Datos del año escolar ───────────────────────────────────────────────

  @ApiProperty({ description: 'Año calendario lectivo', example: 2028 })
  @IsInt({ message: 'anio debe ser un número entero' })
  @Min(2000, { message: 'anio no puede ser menor a 2000' })
  @Max(2100, { message: 'anio no puede ser mayor a 2100' })
  @IsNotEmpty()
  anio: number;

  @ApiProperty({ description: 'Fecha de inicio (YYYY-MM-DD)', example: '2028-03-01' })
  @IsDateString({}, { message: 'fecha_inicio debe tener formato de fecha válido' })
  @IsNotEmpty()
  fecha_inicio: string;

  @ApiProperty({ description: 'Fecha de fin (YYYY-MM-DD)', example: '2028-12-20' })
  @IsDateString({}, { message: 'fecha_fin debe tener formato de fecha válido' })
  @IsNotEmpty()
  fecha_fin: string;

  @ApiProperty({
    description: 'Modalidad de periodos',
    enum: modalidad_periodo,
    example: modalidad_periodo.BIMESTRE,
  })
  @IsEnum(modalidad_periodo, {
    message: 'num_periodos debe ser BIMESTRE, TRIMESTRE o SEMESTRE',
  })
  @IsNotEmpty()
  num_periodos: modalidad_periodo;

  @ApiProperty({
    description: 'Inicio del periodo de matrícula de las familias (YYYY-MM-DD)',
    example: '2027-12-01',
  })
  @IsDateString({}, { message: 'La fecha de inicio de matrícula no tiene un formato válido' })
  @IsNotEmpty({ message: 'Indique la fecha de inicio de la matrícula' })
  fecha_inicio_matricula: string;

  @ApiProperty({
    description: 'Fin del periodo de matrícula de las familias (YYYY-MM-DD)',
    example: '2028-02-28',
  })
  @IsDateString({}, { message: 'La fecha de fin de matrícula no tiene un formato válido' })
  @IsNotEmpty({ message: 'Indique la fecha de fin de la matrícula' })
  fecha_fin_matricula: string;

  // ─── Configuración financiera ────────────────────────────────────────────

  @ApiProperty({ description: 'Monto de matrícula (S/.)', example: 700 })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'monto_matricula debe ser un número válido' })
  @Min(0)
  monto_matricula: number;

  @ApiProperty({ description: 'Monto de pensión mensual (S/.)', example: 650 })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'monto_pension debe ser un número válido' })
  @Min(0)
  monto_pension: number;

  @ApiProperty({ description: 'Porcentaje de mora mensual', example: 5 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  porcentaje_mora: number;

  @ApiProperty({ description: 'Número de pensiones del año (1-12)', example: 10 })
  @IsInt()
  @Min(1)
  @Max(12)
  numero_pensiones: number;

  @ApiProperty({ description: 'Indica si se aplica mora por pago tardío', example: true })
  @IsBoolean({ message: 'aplica_mora debe ser booleano' })
  aplica_mora: boolean;

  @ApiProperty({ description: 'Días de gracia antes de aplicar mora', example: 0 })
  @IsInt()
  @Min(0)
  dias_gracia: number;

  @ApiProperty({
    description: 'Cronograma de cuotas (debe tener exactamente numero_pensiones entradas)',
    type: [CuotaCronogramaDto],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'cronograma debe tener al menos una cuota' })
  @ValidateNested({ each: true })
  @Type(() => CuotaCronogramaDto)
  cronograma: CuotaCronogramaDto[];
}
