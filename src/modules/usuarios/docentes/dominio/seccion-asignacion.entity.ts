import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Información de la sección donde se imparte el curso
 */
export class SeccionAsignacionEntity {
  @ApiProperty({ description: 'ID de la sección grado año (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección', example: 'Sección B' })
  nombre: string;

  @ApiProperty({ description: 'Aforo de la sección', example: 30 })
  aforo: number;
}
