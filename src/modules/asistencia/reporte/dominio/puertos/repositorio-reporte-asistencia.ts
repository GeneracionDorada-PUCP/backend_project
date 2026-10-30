import type { AsistenciaDelPeriodo, PeriodoAcademico } from '../tipos/reporte.types.js';

/**
 * @description Puerto de lectura del reporte de asistencia: los periodos del año de una sección y la
 * asistencia de sus alumnos confirmados en un periodo o en todo el año.
 */
export abstract class RepositorioReporteAsistencia {
  /** Lista los periodos del año escolar de la sección, ordenados por su número de orden. */
  abstract listarPeriodosDeLaSeccion(seccionId: string): Promise<PeriodoAcademico[]>;

  /**
   * Lee a los alumnos con matrícula confirmada, ordenados por apellidos y nombres, con sus registros
   * entre el primer y el último día del periodo. Un periodo que no es del año de la sección devuelve
   * alumnos y registros vacíos.
   */
  abstract leerAsistenciaDelPeriodo(
    seccionId: string,
    periodoId: string,
  ): Promise<AsistenciaDelPeriodo>;

  /**
   * Igual que `leerAsistenciaDelPeriodo`, pero con los registros desde el primer día del primer periodo
   * hasta el último día del último periodo del año de la sección.
   */
  abstract leerAsistenciaDelAnio(seccionId: string): Promise<AsistenciaDelPeriodo>;
}
