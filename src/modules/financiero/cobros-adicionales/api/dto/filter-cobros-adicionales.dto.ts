import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * @description Filtro del listado de cobros adicionales por año escolar
 */
export class FilterCobrosAdicionalesDto {
  @ApiPropertyOptional({ description: 'Año escolar (UUID); por defecto, el año activo' })
  @IsOptional()
  @IsUUID('all', { message: 'anioEscolarId debe ser un UUID válido' })
  anioEscolarId?: string;
}
