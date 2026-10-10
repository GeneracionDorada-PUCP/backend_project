import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Información del grado escolar
 */
export class GradoAsignacionEntity {
  @ApiProperty({ description: 'ID del grado (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre del grado', example: '3° Secundaria' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Nivel educativo del grado',
    example: 'Secundaria',
    nullable: true,
  })
  nivel?: string | null;
}
