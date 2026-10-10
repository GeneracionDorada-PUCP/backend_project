import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Información del año escolar
 */
export class AnioEscolarAsignacionEntity {
  @ApiProperty({ description: 'ID del año escolar (UUID)' })
  id: string;

  @ApiProperty({ description: 'Año numérico', example: 2026 })
  anio: number;

  @ApiProperty({ description: 'Estado del año escolar', example: 'activo' })
  estado: string;
}
