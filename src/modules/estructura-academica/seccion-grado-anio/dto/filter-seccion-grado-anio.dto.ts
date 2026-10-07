import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsUUID } from 'class-validator';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description DTO de filtrado para consulta de secciones de grado por año lectivo
 */
export class FilterSeccionGradoAnioDto {
  @ApiProperty({
    description: 'Identificador único (UUID) del año escolar a consultar (obligatorio)',
    example: 'a1b2c3d4-1234-5678-9abc-def012345678',
  })
  @IsNotEmpty({ message: 'El anioEscolarId es obligatorio para consultar las secciones' })
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId!: string;

  @ApiPropertyOptional({
    description: 'Identificador único (UUID) del grado escolar para filtrar las secciones de dicho grado',
    example: 'b2c3d4e5-2345-6789-0abc-def123456789',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El gradoId debe ser un UUID v4 válido' })
  gradoId?: string;
}
