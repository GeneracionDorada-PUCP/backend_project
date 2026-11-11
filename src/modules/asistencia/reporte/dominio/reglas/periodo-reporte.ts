import { ID_PERIODO_ANIO, type PeriodoAcademico } from '../tipos/reporte.types.js';

/** Un periodo se puede reportar desde su primer día; antes no hay nada que contar. */
export function esPeriodoSeleccionable(periodo: PeriodoAcademico, hoy: string): boolean {
  return periodo.inicio <= hoy;
}

/**
 * Elige el periodo con el que abre el reporte: el que contiene hoy; si hoy cae entre dos bimestres, el
 * último que terminó; y `null` si ninguno ha empezado todavía. Las fechas `AAAA-MM-DD` se comparan
 * como texto porque ese formato conserva el orden cronológico.
 */
export function elegirPeriodoPorDefecto(
  periodos: readonly PeriodoAcademico[],
  hoy: string,
): PeriodoAcademico | null {
  const empezados = periodos
    .filter((periodo) => periodo.inicio <= hoy)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  return empezados.at(-1) ?? null;
}

/** Último día que cuenta en el reporte: hoy mientras el periodo está en curso, o su último día. */
export function fechaDeCorte(periodo: PeriodoAcademico, hoy: string): string {
  return hoy < periodo.fin ? hoy : periodo.fin;
}

/** Periodo sintético «Todo el año»: del inicio del primer bimestre al fin del último. */
export function periodoDelAnio(periodos: readonly PeriodoAcademico[]): PeriodoAcademico | null {
  if (periodos.length === 0) {
    return null;
  }
  return {
    id: ID_PERIODO_ANIO,
    orden: 0,
    inicio: periodos.reduce(
      (menor, p) => (p.inicio < menor ? p.inicio : menor),
      periodos[0].inicio,
    ),
    fin: periodos.reduce((mayor, p) => (p.fin > mayor ? p.fin : mayor), periodos[0].fin),
  };
}
