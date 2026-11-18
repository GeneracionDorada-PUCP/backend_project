import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoCelda } from '../../dominio/modelo/tipo-celda.js';

/** Aula de una clase: su espacio propio o, si no tiene, el aula base de la sección. */
export class EspacioDeClaseRespuesta {
  @ApiProperty({
    description: 'Identificador del espacio (UUID)',
    example: '9b2f4c1d-6e7a-4f08-8a3b-5c6d7e8f9a0b',
  })
  id: string;

  @ApiProperty({ description: 'Nombre del espacio', example: 'Laboratorio de Ciencias' })
  nombre: string;

  @ApiProperty({
    description: 'PROPIA si la clase tiene su propio espacio; AULA_BASE si usa la de la sección',
    enum: ['PROPIA', 'AULA_BASE'],
    enumName: 'OrigenEspacioDeClase',
  })
  origen: 'PROPIA' | 'AULA_BASE';
}

/**
 * @description Celda de la matriz para un día y una franja. `VACIA` no tiene clase; `INICIO` es la
 * primera franja de una clase e indica cuántas franjas ocupa; `CONTINUACION` es una franja
 * posterior de la misma clase y debe dibujarse como parte de la celda de inicio.
 */
export class CeldaMatrizRespuesta {
  @ApiProperty({
    description: 'Tipo de celda',
    enum: TipoCelda,
    enumName: 'TipoCeldaMatriz',
  })
  tipo: TipoCelda;

  @ApiPropertyOptional({
    description: 'Curso de la clase (solo en INICIO y CONTINUACION)',
    example: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
  })
  componenteId?: string;

  @ApiPropertyOptional({
    description: 'Docente de la clase (solo en INICIO y CONTINUACION)',
    example: '3f1b6a52-8c0e-4d7a-9b1e-2a6c5d4e7f80',
  })
  docenteId?: string;

  @ApiPropertyOptional({
    description: 'Cantidad de franjas que ocupa la clase (solo en INICIO)',
    example: 2,
  })
  alto?: number;

  @ApiPropertyOptional({
    description:
      'Aula de la clase (solo en INICIO y CONTINUACION); ausente si no tiene espacio propio ni la sección aula base',
    type: () => EspacioDeClaseRespuesta,
  })
  espacio?: EspacioDeClaseRespuesta;
}
