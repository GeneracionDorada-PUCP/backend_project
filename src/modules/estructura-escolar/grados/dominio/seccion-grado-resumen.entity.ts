import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Representación resumida de una sección asociada a un grado en un año escolar
 */
export class SeccionGradoResumenEntity {
  @ApiProperty({ description: 'Identificador único de la sección (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección (ej. A, B, Única)' })
  nombre: string;

  @ApiProperty({ description: 'Aforo máximo de estudiantes en la sección' })
  aforo: number;

  @ApiPropertyOptional({
    description: 'Nombre completo del docente tutor asignado',
    nullable: true,
  })
  docenteTutor?: string | null;
}
