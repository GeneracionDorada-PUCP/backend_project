import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Receso de la jornada tal como lo devuelve la API.
 */
export class RecesoJornadaRespuesta {
  @ApiProperty({
    description: 'Número de la hora pedagógica después de la cual ocurre el receso',
    example: 4,
  })
  despuesDeHora: number;

  @ApiProperty({ description: 'Duración del receso en minutos', example: 30 })
  duracionMin: number;
}
