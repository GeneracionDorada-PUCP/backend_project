import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * @description Información del horario escolar asociado a la asignación
 */
export class HorarioAsignacionEntity {
  @ApiProperty({ description: 'ID del horario (UUID)' })
  id: string;

  @ApiProperty({ description: 'Estado del horario', example: 'Publicado' })
  estado: string;

  @ApiPropertyOptional({
    description: 'Fecha en que se publicó el horario',
    nullable: true,
  })
  fechaPublicacion?: Date | null;
}
