import { ApiProperty } from '@nestjs/swagger';
import type { EstadoAnioEscolar } from '../../dominio/tipos/consultas.types.js';

/**
 * @description Sección de un grado en un año escolar, con los datos que la pantalla muestra.
 */
export class SeccionResumenRespuesta {
  @ApiProperty({
    description: 'Identificador de la sección (UUID)',
    example: 'f357c6a2-d7df-439b-b38a-ffe594f5d4ad',
  })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección', example: 'A' })
  nombre: string;

  @ApiProperty({
    description: 'Identificador del grado (UUID)',
    example: '0c9d4b8e-6f21-4a3c-8d57-91e2b3a4c5d6',
  })
  gradoId: string;

  @ApiProperty({ description: 'Nombre del grado', example: '1° Secundaria' })
  gradoNombre: string;

  @ApiProperty({
    description: 'Identificador del año escolar (UUID)',
    example: '7a1e3c5b-2d4f-4a6b-8c9d-0e1f2a3b4c5d',
  })
  anioEscolarId: string;

  @ApiProperty({
    description: 'Estado del año escolar; un año cerrado no admite cambios en el horario',
    enum: ['POR_ABRIR', 'ACTIVO', 'CERRADO'],
    enumName: 'EstadoAnioEscolar',
  })
  estadoAnio: EstadoAnioEscolar;

  @ApiProperty({ description: 'Capacidad de la sección (el aula es la sección)', example: 30 })
  aforo: number;
}
