import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { FiltroAsignacionesDocente } from '../../dominio/docente.types.js';

/**
 * @description DTO para filtrar la carga lectiva / asignación de cursos de un docente
 */
export class FilterAsignacionesDocenteDto implements FiltroAsignacionesDocente {
  @ApiPropertyOptional({
    description:
      'Identificador único (UUID v4) del año escolar para filtrar la carga lectiva',
    example: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
  })
  @IsOptional()
  @IsUUID('4', {
    message: 'anioEscolarId debe ser un UUID v4 válido',
  })
  anioEscolarId?: string;

  @ApiPropertyOptional({
    description:
      'Identificador único (UUID v4) del periodo académico para filtrar las asignaciones',
    example: 'b2c3d4e5-f6a7-8b9c-0d1e-2f3a4b5c6d7e',
  })
  @IsOptional()
  @IsUUID('4', {
    message: 'periodoAcademicoId debe ser un UUID v4 válido',
  })
  periodoAcademicoId?: string;
}
