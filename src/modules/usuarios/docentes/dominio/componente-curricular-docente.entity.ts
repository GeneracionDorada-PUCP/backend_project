import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Representa un componente curricular (especialidad) asociado al docente
 */
export class ComponenteCurricularDocenteEntity {
  @ApiProperty({ description: 'ID del componente curricular (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre o denominación del componente curricular' })
  nombre: string;

  @ApiPropertyOptional({
    description: 'Código o descripción resumida del componente curricular',
    nullable: true,
  })
  codigo?: string | null;
}
