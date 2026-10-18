/**
 * @description Días de la semana en que hay clases. Los valores coinciden con el enum
 * `dia_semana` de la base de datos (de lunes a viernes).
 */
export enum DiaSemana {
  LUNES = 'LUNES',
  MARTES = 'MARTES',
  MIERCOLES = 'MIERCOLES',
  JUEVES = 'JUEVES',
  VIERNES = 'VIERNES',
}

/** Días con clases, en el orden en que se muestran en la matriz. */
export const DIAS_LECTIVOS: readonly DiaSemana[] = [
  DiaSemana.LUNES,
  DiaSemana.MARTES,
  DiaSemana.MIERCOLES,
  DiaSemana.JUEVES,
  DiaSemana.VIERNES,
];
