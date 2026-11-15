import { ErrorConfiguracion } from '../errores/error-configuracion.js';
import type { AnioConfigurable } from '../tipos/jornada-configurada.types.js';
import { EstadoAnioEscolar } from '../../../armado-horarios/dominio/modelo/estado-anio-escolar.js';
import { MotivoBloqueoJornada } from '../modelo/motivo-bloqueo-jornada.js';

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
  if (anio.estado === EstadoAnioEscolar.CERRADO) {
    return MotivoBloqueoJornada.ANIO_CERRADO;
  }
  if (hoy >= anio.fechaInicio) {
    return MotivoBloqueoJornada.CLASES_INICIADAS;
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

  if (motivo === MotivoBloqueoJornada.ANIO_CERRADO) {
    throw ErrorConfiguracion.anioCerrado();
  }
  if (motivo === MotivoBloqueoJornada.CLASES_INICIADAS) {
    throw ErrorConfiguracion.clasesIniciadas(anio.fechaInicio);
  }
}
