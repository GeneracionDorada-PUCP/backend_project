import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Sección de un año escolar con su aforo y vacantes disponibles (AD-H02)
 */
export class SeccionVacantesEntity {
  @ApiProperty({ description: 'ID de la sección (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección', example: 'A' })
  nombre: string;

  @ApiProperty({ description: 'ID del grado (UUID)' })
  gradoId: string;

  @ApiProperty({ description: 'Nombre del grado' })
  gradoNombre: string;

  @ApiProperty({ description: 'Aforo máximo del aula', example: 30 })
  aforo: number;

  @ApiProperty({ description: 'Matrículas vigentes (no anuladas) en la sección', example: 28 })
  matriculados: number;

  @ApiProperty({ description: 'Vacantes disponibles (aforo - matriculados)', example: 2 })
  vacantes: number;
}
