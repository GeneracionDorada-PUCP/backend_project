import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Representa el grado escolar de la sección tutelada
 */
export class GradoTutoriaEntity {
  @ApiProperty({ description: 'ID del grado escolar (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre del grado', example: '1° Primaria' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Nivel educativo deducido o asignado al grado',
    example: 'Primaria',
    nullable: true,
  })
  nivel?: string | null;
}
