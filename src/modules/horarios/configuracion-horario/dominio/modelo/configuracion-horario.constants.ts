/**
 * @description Límites de la jornada escolar. Los valida el dominio al generar las franjas y el DTO
 * de entrada, para que la API rechace de entrada valores fuera de rango.
 */

/** Máximo de horas pedagógicas que puede tener una jornada. */
export const MAX_HORAS_PEDAGOGICAS = 24;

/** Duración máxima, en minutos, de una hora pedagógica. */
export const MAX_DURACION_HORA_MIN = 180;

/** Duración máxima, en minutos, de un receso. */
export const MAX_DURACION_RECESO_MIN = 180;

/** Zona horaria con la que se decide si las clases de un año ya iniciaron. */
export const ZONA_HORARIA_COLEGIO = 'America/Lima';
