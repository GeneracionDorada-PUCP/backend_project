import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Hora pedagógica de la jornada, ya calculada, tal como la devuelve la API.
 */
export class FranjaJornadaRespuesta {
  @ApiProperty({
    description: 'Identificador de la franja (UUID)',
    format: 'uuid',
    example: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  })
  id: string;

  @ApiProperty({ description: 'Número de la hora pedagógica, desde 1', example: 1 })
  orden: number;

  @ApiProperty({ description: 'Hora de inicio, HH:mm', example: '08:00' })
  horaInicio: string;

  @ApiProperty({ description: 'Hora de fin, HH:mm', example: '08:45' })
  horaFin: string;
}
