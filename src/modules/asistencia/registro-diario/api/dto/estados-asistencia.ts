import type { EstadoAsistencia } from '../../dominio/tipos/asistencia.types.js';

/** Estados que acepta la API; la pantalla muestra AUSENTE como «Inasistencia». */
export const ESTADOS_ASISTENCIA: readonly EstadoAsistencia[] = ['PRESENTE', 'TARDANZA', 'AUSENTE'];

export const MAX_ALUMNOS_POR_ENVIO = 200;
export const MAX_CARACTERES_OBSERVACION = 500;
