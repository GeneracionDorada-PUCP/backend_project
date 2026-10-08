import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { FiltroTutoriaDocente } from '../../dominio/docente.types.js';

/**
 * @description DTO para filtrar las tutorías asignadas a un docente
 */
export class FilterTutoriaDocenteDto implements FiltroTutoriaDocente {
  @ApiPropertyOptional({
    description:
      'Identificador único (UUID v4) del año escolar para filtrar las secciones donde el docente es tutor',
    example: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
  })
  @IsOptional()
  @IsUUID('4', {
    message: 'anioEscolarId debe ser un UUID v4 válido',
  })
  anioEscolarId?: string;
}
