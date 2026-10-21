import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Hora pedagógica de la jornada.
 */
export class FranjaRespuesta {
  @ApiProperty({
    description: 'Identificador de la franja (UUID)',
    example: 'b1c2d3e4-f5a6-4b7c-8d9e-0a1b2c3d4e5f',
  })
  id: string;

  @ApiProperty({ description: 'Posición de la franja en la jornada, desde 1', example: 1 })
  orden: number;

  @ApiProperty({ description: 'Hora de inicio en formato HH:mm', example: '08:00' })
  horaInicio: string;

  @ApiProperty({ description: 'Hora de fin en formato HH:mm', example: '08:45' })
  horaFin: string;
}
