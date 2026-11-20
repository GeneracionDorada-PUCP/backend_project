import { ApiProperty } from '@nestjs/swagger';
import { FilaProcesoMatriculaEntity } from './fila-proceso-matricula.entity.js';

/**
 * @description Indicadores del panel "Gestión de matrículas" para un año escolar
 */
export class ResumenProcesoEntity {
  @ApiProperty()
  anioEscolarId: string;

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiProperty({ description: 'Estudiantes que participan en el proceso del año', example: 248 })
  totalEstudiantes: number;

  @ApiProperty({ description: 'Fichas enviadas que esperan la revisión del encargado' })
  pendienteValidacion: number;

  @ApiProperty({ description: 'Familias que aún no envían la ficha o deben corregirla' })
  pendienteActualizacion: number;

  @ApiProperty({ description: 'Fichas aprobadas con la orden de pago emitida' })
  pendientePago: number;

  @ApiProperty({ description: 'Estudiantes con el derecho de matrícula pagado' })
  matriculados: number;

  @ApiProperty({ description: 'Estudiantes retirados del colegio en el año' })
  retirados: number;
}

/**
 * @description Página del listado completo del proceso de matrícula
 */
export class ListadoProcesoEntity {
  @ApiProperty({ type: [FilaProcesoMatriculaEntity] })
  elementos: FilaProcesoMatriculaEntity[];

  @ApiProperty({ description: 'Total de estudiantes que cumplen los filtros', example: 230 })
  total: number;

  @ApiProperty({ example: 1 })
  pagina: number;

  @ApiProperty({ example: 10 })
  tamanoPagina: number;
}
