import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { FiltroSeccionGradoAnio } from '../../dominio/seccion-grado-anio.types.js';

/**
 * @description DTO de filtrado para consulta de secciones de grado por año lectivo
 */
export class FilterSeccionGradoAnioDto implements FiltroSeccionGradoAnio {
  @ApiProperty({
    description: 'Identificador único (UUID) del año escolar a consultar (obligatorio)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El anioEscolarId es obligatorio para consultar las secciones' })
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId!: string;

  @ApiPropertyOptional({
    description:
      'Identificador único (UUID) del grado escolar para filtrar las secciones de dicho grado',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El gradoId debe ser un UUID v4 válido' })
  gradoId?: string;
}
