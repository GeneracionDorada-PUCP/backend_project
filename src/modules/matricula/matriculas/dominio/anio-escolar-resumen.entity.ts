import { ApiProperty } from '@nestjs/swagger';
import { estado_anio_escolar } from '@prisma/client';

/**
 * @description Año escolar resumido de la matrícula
 */
export class AnioEscolarResumenEntity {
  @ApiProperty({ description: 'ID del año escolar (UUID)' })
  id: string;

  @ApiProperty({ description: 'Año lectivo', example: 2027 })
  anio: number;

  @ApiProperty({ description: 'Estado del año escolar', enum: estado_anio_escolar })
  estado: estado_anio_escolar;
}
