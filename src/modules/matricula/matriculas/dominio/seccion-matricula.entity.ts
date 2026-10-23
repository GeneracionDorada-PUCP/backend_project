import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Sección y grado asignados en la matrícula
 */
export class SeccionMatriculaEntity {
  @ApiProperty({ description: 'ID de la sección (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección', example: 'A' })
  nombre: string;

  @ApiProperty({ description: 'ID del grado (UUID)' })
  gradoId: string;

  @ApiProperty({ description: 'Nombre del grado', example: '1.º de secundaria' })
  gradoNombre: string;
}
