import { ErrorAsistencia } from '../../../compartido/dominio/errores/error-asistencia.js';
import type {
  CambioEntrada,
  DatosRegistro,
  EstadoAsistencia,
  RegistroEntrada,
} from '../tipos/asistencia.types.js';
import { normalizarObservacion } from './normalizar-observacion.js';

export interface ActualizacionRegistro {
  matriculaId: string;
  estado?: EstadoAsistencia;
  observacion?: string | null;
}

/** Registro nuevo para una matrícula que aún no lo tiene; el estado es obligatorio al crearlo. */
function registroNuevo(
  cambio: CambioEntrada,
  observacion: string | null | undefined,
): RegistroEntrada {
  if (!cambio.estado) {
    throw ErrorAsistencia.estadoObligatorio();
  }
  return {
    matriculaId: cambio.matriculaId,
    estado: cambio.estado,
    observacion: observacion ?? null,
  };
}

/** Campos que cambian respecto de lo guardado; `null` si el cambio no modifica nada. */
function actualizacionDe(
  cambio: CambioEntrada,
  guardado: DatosRegistro,
  observacion: string | null | undefined,
): ActualizacionRegistro | null {
  const cambiaEstado =
    cambio.estado !== null && cambio.estado !== undefined && cambio.estado !== guardado.estado;
  const cambiaObservacion = observacion !== undefined && observacion !== guardado.observacion;
  if (!cambiaEstado && !cambiaObservacion) {
    return null;
  }
  return {
    matriculaId: cambio.matriculaId,
    ...(cambiaEstado && { estado: cambio.estado }),
    ...(cambiaObservacion && { observacion }),
  };
}

/**
 * Decide qué escribir al corregir la asistencia del día: crea el registro de las matrículas que aún
 * no lo tienen (por ejemplo, un alumno confirmado después de guardar) y actualiza solo los campos que
 * cambian. Los registros de matrículas que ya no están confirmadas se dejan intactos.
 *
 * @param existentes Registros guardados del día, por matrícula.
 * @param confirmadas Matrículas confirmadas de la sección.
 * @param cambios Cambios recibidos; cada uno trae solo lo que se modifica.
 * @throws ErrorAsistencia `MATRICULA_AJENA` si un cambio no es de una matrícula confirmada de la
 * sección, o `ESTADO_OBLIGATORIO` si hay que crear un registro y falta el estado.
 */
export function planificarCorreccion(
  existentes: ReadonlyMap<string, DatosRegistro>,
  confirmadas: ReadonlySet<string>,
  cambios: readonly CambioEntrada[],
): { crear: RegistroEntrada[]; actualizar: ActualizacionRegistro[] } {
  const crear: RegistroEntrada[] = [];
  const actualizar: ActualizacionRegistro[] = [];

  for (const cambio of cambios) {
    if (!confirmadas.has(cambio.matriculaId)) {
      throw ErrorAsistencia.matriculaAjena();
    }

    const observacion =
      cambio.observacion === undefined ? undefined : normalizarObservacion(cambio.observacion);
    const guardado = existentes.get(cambio.matriculaId);

    if (!guardado) {
      crear.push(registroNuevo(cambio, observacion));
      continue;
    }

    const actualizacion = actualizacionDe(cambio, guardado, observacion);
    if (actualizacion) {
      actualizar.push(actualizacion);
    }
  }

  return { crear, actualizar };
}
