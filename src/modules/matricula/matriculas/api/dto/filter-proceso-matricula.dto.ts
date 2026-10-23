import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { EstadoProcesoMatricula } from '../../dominio/estado-proceso.js';
import { FilterAnioProcesoDto } from './filter-anio-proceso.dto.js';

/**
 * @description Filtros y paginación del listado completo del proceso de matrícula
 */
export class FilterProcesoMatriculaDto extends FilterAnioProcesoDto {
  @ApiPropertyOptional({ description: 'Texto a buscar en nombres, apellidos, DNI o código' })
  @IsOptional()
  @IsString({ message: 'El texto de búsqueda debe ser texto' })
  @MaxLength(100, { message: 'El texto de búsqueda no debe superar los 100 caracteres' })
  buscar?: string;

  @ApiPropertyOptional({ description: 'Grado destino (UUID)' })
  @IsOptional()
  @IsUUID('4', { message: 'gradoId debe ser un UUID válido' })
  gradoId?: string;

  @ApiPropertyOptional({ description: 'Sección asignada (UUID)' })
  @IsOptional()
  @IsUUID('4', { message: 'seccionGradoAnioId debe ser un UUID válido' })
  seccionGradoAnioId?: string;

  @ApiPropertyOptional({ enum: EstadoProcesoMatricula })
  @IsOptional()
  @IsEnum(EstadoProcesoMatricula, { message: 'El estado del proceso no es válido' })
  estado?: EstadoProcesoMatricula;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La página debe ser un número entero' })
  @Min(1, { message: 'La página debe ser 1 o mayor' })
  pagina?: number;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El tamaño de página debe ser un número entero' })
  @Min(1, { message: 'El tamaño de página debe ser 1 o mayor' })
  @Max(100, { message: 'El tamaño de página no debe superar 100' })
  tamanoPagina?: number;
}
