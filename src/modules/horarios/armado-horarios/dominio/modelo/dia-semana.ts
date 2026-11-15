import { dia_semana as DiaSemana } from '@prisma/client';

/**
 * @description Días de la semana en que hay clases. Es el enum `dia_semana` de la base de datos
 * (de lunes a viernes), tal como lo genera Prisma: si la base cambia, cambia aquí sin tocar nada.
 */
export { DiaSemana };

/** Días con clases, en el orden en que se muestran en la matriz. */
export const DIAS_LECTIVOS: readonly DiaSemana[] = [
  DiaSemana.LUNES,
  DiaSemana.MARTES,
  DiaSemana.MIERCOLES,
  DiaSemana.JUEVES,
  DiaSemana.VIERNES,
];
