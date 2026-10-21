import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Docente con el nombre a mostrar.
 */
export class DocenteResumenRespuesta {
  @ApiProperty({
    description: 'Identificador del docente (UUID)',
    example: '3f1b6a52-8c0e-4d7a-9b1e-2a6c5d4e7f80',
  })
  id: string;

  @ApiProperty({ description: 'Nombre a mostrar del docente', example: 'Carlos Mendoza' })
  nombre: string;

  @ApiProperty({
    description:
      'False si el docente fue desactivado o dado de baja y ya no puede dictar clases; conviene cambiarlo',
    example: true,
  })
  disponible: boolean;
}
