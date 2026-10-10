import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Representa el año escolar de la sección tutelada
 */
export class AnioEscolarTutoriaEntity {
  @ApiProperty({ description: 'ID del año escolar (UUID)' })
  id: string;

  @ApiProperty({ description: 'Año numérico', example: 2026 })
  anio: number;

  @ApiProperty({ description: 'Estado del año escolar', example: 'activo' })
  estado: string;
}
