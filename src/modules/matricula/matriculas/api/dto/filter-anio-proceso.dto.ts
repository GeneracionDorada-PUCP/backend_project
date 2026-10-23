import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * @description Año escolar del proceso de matrícula. Si no se envía, se usa el próximo año por
 * abrir o, si no hay, el año activo.
 */
export class FilterAnioProcesoDto {
  @ApiPropertyOptional({ description: 'Año escolar (UUID)' })
  @IsOptional()
  @IsUUID('4', { message: 'anioEscolarId debe ser un UUID válido' })
  anioEscolarId?: string;
}
