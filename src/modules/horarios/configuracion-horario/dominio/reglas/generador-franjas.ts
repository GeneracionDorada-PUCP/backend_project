import {
  MAX_DURACION_HORA_MIN,
  MAX_DURACION_RECESO_MIN,
  MAX_HORAS_PEDAGOGICAS,
} from '../modelo/configuracion-horario.constants.js';
import { ErrorConfiguracion } from '../errores/error-configuracion.js';
import type { FranjaGenerada, ParametrosHorario } from '../tipos/configuracion-horario.types.js';
import { convertirAMinutos, formatearHora } from './hora.js';

const ULTIMO_MINUTO_DEL_DIA = 1439;

/**
 * Genera las horas pedagógicas de forma encadenada: cada una empieza cuando termina la anterior y,
 * si hay un receso después de ella, se suma su duración antes de la siguiente.
 *
 * @param parametros Hora de inicio, duración, cantidad de horas y recesos de la jornada.
 * @returns Las franjas en orden, de la hora 1 a la última.
 * @throws ErrorConfiguracion con el código `JORNADA_INVALIDA` si algún valor está fuera de rango,
 * un receso se repite o la jornada termina después de las 23:59.
 */
export function generarFranjas(parametros: ParametrosHorario): FranjaGenerada[] {
  validarParametros(parametros);
  const recesos = indexarRecesos(parametros);
  const franjas: FranjaGenerada[] = [];
  let cursor = convertirAMinutos(parametros.horaInicio);

  for (let orden = 1; orden <= parametros.cantidadHoras; orden += 1) {
    const fin = cursor + parametros.duracionHoraMin;
    if (fin > ULTIMO_MINUTO_DEL_DIA) {
      throw ErrorConfiguracion.jornadaInvalida(
        'La jornada no puede terminar después de las 23:59. Reduzca la cantidad o la duración de las horas pedagógicas.',
      );
    }
    franjas.push({
      orden,
      horaInicio: formatearHora(cursor),
      horaFin: formatearHora(fin),
      horaInicioMinutos: cursor,
      horaFinMinutos: fin,
    });
    cursor = fin + (recesos.get(orden) ?? 0);
  }
  return franjas;
}

function validarParametros(parametros: ParametrosHorario): void {
  const { duracionHoraMin, cantidadHoras } = parametros;

  if (!Number.isInteger(duracionHoraMin) || duracionHoraMin <= 0) {
    throw ErrorConfiguracion.jornadaInvalida(
      'La duración de la hora pedagógica debe ser mayor que 0 minutos.',
    );
  }
  if (duracionHoraMin > MAX_DURACION_HORA_MIN) {
    throw ErrorConfiguracion.jornadaInvalida(
      `La duración de la hora pedagógica no puede superar los ${MAX_DURACION_HORA_MIN} minutos.`,
    );
  }
  if (!Number.isInteger(cantidadHoras) || cantidadHoras <= 0) {
    throw ErrorConfiguracion.jornadaInvalida(
      'La cantidad de horas pedagógicas debe ser mayor que 0.',
    );
  }
  if (cantidadHoras > MAX_HORAS_PEDAGOGICAS) {
    throw ErrorConfiguracion.jornadaInvalida(
      `La cantidad de horas pedagógicas no puede superar ${MAX_HORAS_PEDAGOGICAS}.`,
    );
  }
}

/** Valida los recesos y los indexa por la hora pedagógica después de la cual ocurren. */
function indexarRecesos(parametros: ParametrosHorario): Map<number, number> {
  const recesos = new Map<number, number>();

  for (const receso of parametros.recesos) {
    if (receso.despuesDeHora < 1 || receso.despuesDeHora >= parametros.cantidadHoras) {
      throw ErrorConfiguracion.jornadaInvalida(
        `El receso debe ir después de una hora pedagógica entre 1 y ${parametros.cantidadHoras - 1}.`,
      );
    }
    if (recesos.has(receso.despuesDeHora)) {
      throw ErrorConfiguracion.jornadaInvalida(
        `Ya existe un receso después de la hora pedagógica ${receso.despuesDeHora}.`,
      );
    }
    if (!Number.isInteger(receso.duracionMin) || receso.duracionMin <= 0) {
      throw ErrorConfiguracion.jornadaInvalida(
        'La duración del receso debe ser mayor que 0 minutos.',
      );
    }
    if (receso.duracionMin > MAX_DURACION_RECESO_MIN) {
      throw ErrorConfiguracion.jornadaInvalida(
        `La duración del receso no puede superar los ${MAX_DURACION_RECESO_MIN} minutos.`,
      );
    }
    recesos.set(receso.despuesDeHora, receso.duracionMin);
  }
  return recesos;
}
