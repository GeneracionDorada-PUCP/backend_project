import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Bloque horario específico de la asignación
 */
export class BloqueHorarioAsignacionEntity {
  @ApiProperty({ description: 'ID del bloque horario (UUID)' })
  id: string;

  @ApiProperty({ description: 'Hora de inicio de la clase' })
  horaInicio: Date;

  @ApiProperty({ description: 'Hora de finalización de la clase' })
  horaFin: Date;
}
