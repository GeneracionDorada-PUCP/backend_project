import { ErrorConfiguracion } from '../errores/error-configuracion.js';
import type { AnioConfigurable, MotivoBloqueoJornada } from '../tipos/jornada-configurada.types.js';

/**
 * Indica por qué la jornada de un año no admite cambios, o `null` si se puede editar. La jornada
 * deja de ser editable cuando el año se cerró o cuando las clases ya iniciaron.
 *
 * @param anio Estado y fecha de inicio de clases del año.
 * @param hoy Fecha actual en la zona horaria del colegio, `AAAA-MM-DD`.
 */
export function motivoBloqueoJornada(
  anio: AnioConfigurable,
  hoy: string,
): MotivoBloqueoJornada | null {
  if (anio.estado === 'CERRADO') {
    return 'ANIO_CERRADO';
  }
  if (hoy >= anio.fechaInicio) {
    return 'CLASES_INICIADAS';
  }
  return null;
}

/**
 * Rechaza la operación si la jornada del año no se puede modificar.
 *
 * @throws ErrorConfiguracion con el código `ANIO_CERRADO` o `CLASES_INICIADAS`.
 */
export function exigirJornadaEditable(anio: AnioConfigurable, hoy: string): void {
  const motivo = motivoBloqueoJornada(anio, hoy);

  if (motivo === 'ANIO_CERRADO') {
    throw ErrorConfiguracion.anioCerrado();
  }
  if (motivo === 'CLASES_INICIADAS') {
    throw ErrorConfiguracion.clasesIniciadas(anio.fechaInicio);
  }
}
