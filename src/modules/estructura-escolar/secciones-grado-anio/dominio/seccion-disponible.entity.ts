import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SeccionDisponibleTutoriaResponse } from './seccion-grado-anio.types.js';

/**
 * @description Entidad para representar secciones disponibles para tutoría
 */
export class SeccionDisponibleEntity implements SeccionDisponibleTutoriaResponse {
  @ApiProperty({ description: 'Identificador único de la sección (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección' })
  nombre: string;

  @ApiProperty({ description: 'Aforo máximo de la sección' })
  aforo: number;

  @ApiProperty({ description: 'Identificador UUID del año escolar' })
  anioEscolarId: string;

  @ApiProperty({ description: 'Identificador UUID del grado escolar' })
  gradoId: string;

  @ApiPropertyOptional({ description: 'Identificador del tutor (null)', nullable: true })
  tutorDocenteId: string | null;

  @ApiProperty({ description: 'Resumen del grado escolar' })
  grado: {
    id: string;
    nombre: string;
    nivel?: string | null;
  };

  @ApiProperty({ description: 'Resumen del año escolar' })
  anioEscolar: {
    id: string;
    anio: number;
  };
}
