import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Información del componente curricular (asignatura/especialidad) asignado
 */
export class ComponenteCurricularAsignacionEntity {
  @ApiProperty({ description: 'ID del componente curricular (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la materia o componente curricular' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Código o descripción resumida del componente',
    nullable: true,
  })
  codigo?: string | null;

  @ApiPropertyOptional({
    description: 'Horas pedagógicas semanales de la materia',
    nullable: true,
    example: 4,
  })
  horasSemanas?: number | null;
}
