import type {
  AlumnoConfirmado,
  EstadoAsistencia,
  SeccionDelTutor,
} from '../../../compartido/dominio/tipos/asistencia-comun.types.js';

/** Id del periodo sintético «Todo el año»: va del inicio del primer bimestre al fin del último. */
export const ID_PERIODO_ANIO = 'anio';

/** Bimestre del año escolar, con fechas `AAAA-MM-DD` incluidas. */
export interface PeriodoAcademico {
  id: string;
  orden: number;
  inicio: string;
  fin: string;
}

export interface PeriodoDelReporte extends PeriodoAcademico {
  /** Falso mientras el periodo no ha empezado: no hay nada que reportar. */
  seleccionable: boolean;
}

/** Registro de un alumno en un día, con el motivo de su justificación si la tiene. */
export interface RegistroDetallado {
  matriculaId: string;
  fecha: string;
  estado: EstadoAsistencia;
  observacion: string | null;
  motivoJustificacion: string | null;
}

/** Lo que se lee de la base para armar el reporte de un periodo. */
export interface AsistenciaDelPeriodo {
  alumnos: AlumnoConfirmado[];
  registros: RegistroDetallado[];
}

/**
 * Totales de un alumno en el periodo. Incidencia es una tardanza o una inasistencia. La tardanza
 * cuenta como asistencia en `porcentajeAsistencia`, que es `null` si el alumno no tiene registros.
 */
export interface ResumenAlumno extends AlumnoConfirmado {
  presentes: number;
  tardanzas: number;
  inasistencias: number;
  diasConRegistro: number;
  porcentajeAsistencia: number | null;
  incidencias: number;
  justificadas: number;
  inasistenciasJustificadas: number;
  tardanzasJustificadas: number;
}

export interface ResumenSeccion {
  totalInasistencias: number;
  inasistenciasSinJustificar: number;
  totalTardanzas: number;
  tardanzasSinJustificar: number;
  incidencias: number;
  justificadas: number;
  /** Justificadas sobre incidencias de toda la sección; `null` si no hay incidencias. */
  porcentajeJustificadas: number | null;
}

export interface ReporteDeAsistencia {
  seccion: SeccionDelTutor;
  periodos: PeriodoDelReporte[];
  periodo: PeriodoDelReporte | null;
  fechaCorte: string | null;
  resumen: ResumenSeccion;
  alumnos: ResumenAlumno[];
}

/** Una fecha del registro día por día de un alumno; `estado` es `null` si ese día no tiene registro. */
export interface FilaDetalleDiario {
  fecha: string;
  estado: EstadoAsistencia | null;
  observacion: string | null;
  motivoJustificacion: string | null;
}

export interface DetalleDiarioAlumno {
  alumno: AlumnoConfirmado;
  filas: FilaDetalleDiario[];
}
