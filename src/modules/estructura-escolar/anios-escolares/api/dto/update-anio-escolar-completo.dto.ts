import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsDateString,
  IsEnum,
  IsBoolean,
  IsNumber,
  IsArray,
  ValidateNested,
  Min,
  Max,
  IsOptional,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { modalidad_periodo } from '../../dominio/anio-escolar.types.js';
import { CuotaCronogramaDto } from './cuota-cronograma.dto.js';

/**
 * @description Payload para actualizar un año escolar y/o su configuración
 * financiera. Las reglas de qué campos se pueden modificar dependen del
 * estado del año (`POR_ABRIR` vs `ACTIVO`) y se validan en el servicio.
 */
export class UpdateAnioEscolarCompletoDto {
  // ─── Datos del año escolar (solo editables en POR_ABRIR) ────────────────

  @ApiPropertyOptional({ description: 'Fecha de inicio (YYYY-MM-DD)', example: '2028-03-01' })
  @IsDateString({}, { message: 'fecha_inicio debe tener formato de fecha válido' })
  @IsOptional()
  fecha_inicio?: string;

  @ApiPropertyOptional({ description: 'Fecha de fin (YYYY-MM-DD)', example: '2028-12-20' })
  @IsDateString({}, { message: 'fecha_fin debe tener formato de fecha válido' })
  @IsOptional()
  fecha_fin?: string;

  @ApiPropertyOptional({
    description: 'Modalidad de periodos',
    enum: modalidad_periodo,
    example: modalidad_periodo.BIMESTRE,
  })
  @IsEnum(modalidad_periodo, {
    message: 'num_periodos debe ser BIMESTRE, TRIMESTRE o SEMESTRE',
  })
  @IsOptional()
  num_periodos?: modalidad_periodo;

  // ─── Periodo de matrícula (editable mientras el año no esté cerrado) ─────

  @ApiPropertyOptional({ description: 'Inicio del periodo de matrícula (YYYY-MM-DD)' })
  @IsDateString({}, { message: 'La fecha de inicio de matrícula no tiene un formato válido' })
  @IsOptional()
  fecha_inicio_matricula?: string;

  @ApiPropertyOptional({ description: 'Fin del periodo de matrícula (YYYY-MM-DD)' })
  @IsDateString({}, { message: 'La fecha de fin de matrícula no tiene un formato válido' })
  @IsOptional()
  fecha_fin_matricula?: string;

  // ─── Configuración financiera ────────────────────────────────────────────

  @ApiPropertyOptional({ example: 700 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  monto_matricula?: number;

  @ApiPropertyOptional({ example: 650 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  monto_pension?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  @IsOptional()
  porcentaje_mora?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsInt()
  @Min(1)
  @Max(12)
  @IsOptional()
  numero_pensiones?: number;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  aplica_mora?: boolean;

  @ApiPropertyOptional({ example: 0 })
  @IsInt()
  @Min(0)
  @IsOptional()
  dias_gracia?: number;

  @ApiPropertyOptional({ type: [CuotaCronogramaDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CuotaCronogramaDto)
  @IsOptional()
  cronograma?: CuotaCronogramaDto[];
}
