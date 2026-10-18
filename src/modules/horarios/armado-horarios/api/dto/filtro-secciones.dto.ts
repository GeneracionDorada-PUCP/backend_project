import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * @description Filtros para listar las secciones con el estado de su horario.
 */
export class FiltroSeccionesDto {
  @ApiProperty({
    description: 'Año escolar de las secciones',
    format: 'uuid',
    example: '7a1e3c5b-2d4f-4a6b-8c9d-0e1f2a3b4c5d',
  })
  @IsUUID('4', { message: 'anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId: string;

  @ApiPropertyOptional({
    description: 'Si se indica, solo las secciones de este grado',
    format: 'uuid',
    example: '0c9d4b8e-6f21-4a3c-8d57-91e2b3a4c5d6',
  })
  @IsOptional()
  @IsUUID('4', { message: 'gradoId debe ser un UUID v4 válido' })
  gradoId?: string;
}
