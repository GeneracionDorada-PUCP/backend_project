import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * @description Filtros para consultar las secciones con sus vacantes
 */
export class FilterSeccionVacantesDto {
  @ApiProperty({ description: 'Año escolar (UUID)' })
  @IsUUID('4', { message: 'anioEscolarId debe ser un UUID válido' })
  anioEscolarId: string;

  @ApiPropertyOptional({ description: 'Grado (UUID)' })
  @IsOptional()
  @IsUUID('4', { message: 'gradoId debe ser un UUID válido' })
  gradoId?: string;
}
