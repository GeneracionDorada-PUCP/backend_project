import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CodigoErrorHorario } from '../../dominio/errores/codigo-error-horario.js';

/**
 * @description Forma de las respuestas de error de la API. Los errores del armado de horarios
 * agregan un código estable y, cuando aplica, el detalle del conflicto (por ejemplo, la lista de
 * cruces).
 */
export class ErrorApiRespuesta {
  @ApiProperty({ description: 'Código HTTP del error', example: 409 })
  statusCode: number;

  @ApiProperty({
    description: 'Mensaje en español; puede ser una lista cuando falla la validación del cuerpo',
    example: 'Hay cruces de docente o de sección en las franjas elegidas',
  })
  message: string | string[];

  @ApiPropertyOptional({
    description:
      'Código estable del error de negocio, para que el cliente decida qué mostrar. HORARIO_MODIFICADO indica que otra persona editó el horario',
    enum: [...Object.values(CodigoErrorHorario), 'HORARIO_MODIFICADO'],
    example: CodigoErrorHorario.CRUCE,
  })
  codigo?: string;

  @ApiPropertyOptional({
    description:
      'Datos del conflicto. En CRUCE es una lista de cruces; en HORARIO_INCOMPLETO, los cursos que faltan; en HORAS_EXCEDIDAS, las horas del curso',
  })
  detalle?: unknown;

  @ApiProperty({ description: 'Momento del error', type: String, format: 'date-time' })
  timestamp: string;

  @ApiProperty({ description: 'Ruta que se llamó', example: '/api/horarios/secciones/{id}/clases' })
  path: string;
}
