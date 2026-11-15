import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * @description Filtro de «Mi horario»: el año es opcional; sin él se elige el año activo.
 */
export class FiltroMiHorarioDto {
  @ApiPropertyOptional({
    description: 'Año escolar a consultar; si falta, el activo (o el más cercano con clases)',
    format: 'uuid',
    example: '7a1e3c5b-2d4f-4a6b-8c9d-0e1f2a3b4c5d',
  })
  @IsOptional()
  @IsUUID('4', { message: 'anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId?: string;
}
