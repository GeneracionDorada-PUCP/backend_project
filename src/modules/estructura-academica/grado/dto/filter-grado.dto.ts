import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description DTO para filtrar grados y consultar secciones asociadas a un año escolar
 */
export class FilterGradoDto {
  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del año escolar para incluir las secciones correspondientes por grado',
    example: 'a1b2c3d4-1234-5678-9abc-def012345678',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId?: string;
}
