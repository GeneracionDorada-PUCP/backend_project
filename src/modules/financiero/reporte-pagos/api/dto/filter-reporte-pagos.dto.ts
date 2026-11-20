import { ApiPropertyOptional } from '@nestjs/swagger';
import { tipo_pago } from '@prisma/client';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/** Estados que se pueden filtrar en el reporte. */
export const ESTADOS_FILTRO_REPORTE = [
  'PAGADO',
  'PENDIENTE',
  'VENCIDO',
  'NO_PARTICIPANTE',
] as const;

/**
 * @description Filtros del reporte de pagos (AD-H12)
 */
export class FilterReportePagosDto {
  @ApiPropertyOptional({ description: 'Año escolar (UUID); por defecto, el activo' })
  @IsOptional()
  @IsUUID('all', { message: 'anioEscolarId debe ser un UUID válido' })
  anioEscolarId?: string;

  @ApiPropertyOptional({ description: 'Grado (UUID)' })
  @IsOptional()
  @IsUUID('all', { message: 'gradoId debe ser un UUID válido' })
  gradoId?: string;

  @ApiPropertyOptional({ description: 'Sección (UUID)' })
  @IsOptional()
  @IsUUID('all', { message: 'seccionId debe ser un UUID válido' })
  seccionId?: string;

  @ApiPropertyOptional({ enum: tipo_pago })
  @IsOptional()
  @IsIn(Object.values(tipo_pago), { message: 'El tipo de pago no es válido' })
  tipoPago?: tipo_pago;

  @ApiPropertyOptional({ enum: ESTADOS_FILTRO_REPORTE })
  @IsOptional()
  @IsIn(ESTADOS_FILTRO_REPORTE, { message: 'El estado no es válido' })
  estado?: (typeof ESTADOS_FILTRO_REPORTE)[number];

  @ApiPropertyOptional({ description: 'Nombre, apellido, DNI o código del estudiante' })
  @IsOptional()
  @IsString({ message: 'El texto de búsqueda debe ser texto' })
  @MaxLength(100, { message: 'El texto de búsqueda no debe superar los 100 caracteres' })
  buscar?: string;

  @ApiPropertyOptional({ description: 'Vencimiento desde (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString({}, { message: 'La fecha desde no es válida' })
  fechaDesde?: string;

  @ApiPropertyOptional({ description: 'Vencimiento hasta (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString({}, { message: 'La fecha hasta no es válida' })
  fechaHasta?: string;
}
