import { ApiProperty } from '@nestjs/swagger';

/**
 * @description Sección que tutorea la cuenta, tal como la devuelve el reporte.
 */
export class SeccionReporteRespuesta {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'A' })
  nombre: string;

  @ApiProperty({ example: '3ro de Secundaria' })
  grado: string;
}

/**
 * @description Periodo del año escolar. «Todo el año» llega como un periodo con `id` `anio` y `orden` 0.
 */
export class PeriodoReporteRespuesta {
  @ApiProperty({ description: 'Id del periodo, o `anio` para todo el año', example: 'anio' })
  id: string;

  @ApiProperty({ description: 'Número de orden del bimestre; 0 para todo el año', example: 4 })
  orden: number;

  @ApiProperty({ description: 'Primer día, AAAA-MM-DD', example: '2026-09-01' })
  inicio: string;

  @ApiProperty({ description: 'Último día, AAAA-MM-DD', example: '2026-12-18' })
  fin: string;

  @ApiProperty({ description: 'Falso mientras el periodo no ha empezado: no se puede reportar' })
  seleccionable: boolean;
}

/**
 * @description Totales de un alumno en el periodo. La tardanza cuenta como asistencia; una incidencia es
 * una tardanza o una inasistencia.
 */
export class ResumenAlumnoRespuesta {
  @ApiProperty({ format: 'uuid' })
  matriculaId: string;

  @ApiProperty()
  nombres: string;

  @ApiProperty()
  apellidoPaterno: string;

  @ApiProperty({ nullable: true, type: String })
  apellidoMaterno: string | null;

  @ApiProperty({ example: '70123456' })
  dni: string;

  @ApiProperty()
  presentes: number;

  @ApiProperty()
  tardanzas: number;

  @ApiProperty()
  inasistencias: number;

  @ApiProperty({ description: 'Días del periodo, hasta hoy, en que el alumno tiene registro' })
  diasConRegistro: number;

  @ApiProperty({
    description:
      '(presentes + tardanzas) / días con registro, con un decimal; nulo si no hay registros',
    nullable: true,
    type: Number,
  })
  porcentajeAsistencia: number | null;

  @ApiProperty({ description: 'Tardanzas más inasistencias' })
  incidencias: number;

  @ApiProperty({ description: 'Incidencias con justificación' })
  justificadas: number;

  @ApiProperty({ description: 'Inasistencias con justificación' })
  inasistenciasJustificadas: number;

  @ApiProperty({ description: 'Tardanzas con justificación' })
  tardanzasJustificadas: number;
}

/**
 * @description Totales de toda la sección para las tarjetas del reporte.
 */
export class ResumenSeccionRespuesta {
  @ApiProperty()
  totalInasistencias: number;

  @ApiProperty()
  inasistenciasSinJustificar: number;

  @ApiProperty()
  totalTardanzas: number;

  @ApiProperty()
  tardanzasSinJustificar: number;

  @ApiProperty({ description: 'Tardanzas más inasistencias de toda la sección' })
  incidencias: number;

  @ApiProperty()
  justificadas: number;

  @ApiProperty({
    description: 'Justificadas sobre incidencias, con un decimal; nulo si no hay incidencias',
    nullable: true,
    type: Number,
  })
  porcentajeJustificadas: number | null;
}

/**
 * @description Reporte de asistencia de la sección en un periodo, con todos sus alumnos confirmados.
 */
export class ReporteAsistenciaRespuesta {
  @ApiProperty({ type: () => SeccionReporteRespuesta })
  seccion: SeccionReporteRespuesta;

  @ApiProperty({
    type: () => [PeriodoReporteRespuesta],
    description: 'Bimestres del año escolar; no incluye la opción «Todo el año»',
  })
  periodos: PeriodoReporteRespuesta[];

  @ApiProperty({
    type: () => PeriodoReporteRespuesta,
    nullable: true,
    description: 'Periodo reportado; nulo si ningún periodo del año ha empezado',
  })
  periodo: PeriodoReporteRespuesta | null;

  @ApiProperty({
    description: 'Último día contado, AAAA-MM-DD: hoy o el fin del periodo; nulo si no hay periodo',
    nullable: true,
    type: String,
  })
  fechaCorte: string | null;

  @ApiProperty({ type: () => ResumenSeccionRespuesta })
  resumen: ResumenSeccionRespuesta;

  @ApiProperty({ type: () => [ResumenAlumnoRespuesta] })
  alumnos: ResumenAlumnoRespuesta[];
}
