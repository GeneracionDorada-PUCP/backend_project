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
    const { matriculaId } = cambio;
    if (!confirmadas.has(matriculaId)) {
      throw ErrorAsistencia.matriculaAjena();
    }

    const observacion =
      cambio.observacion === undefined ? undefined : normalizarObservacion(cambio.observacion);
    const guardado = existentes.get(matriculaId);

    if (!guardado) {
      if (!cambio.estado) {
        throw ErrorAsistencia.estadoObligatorio();
      }
      crear.push({ matriculaId, estado: cambio.estado, observacion: observacion ?? null });
      continue;
    }

    const cambiaEstado =
      cambio.estado !== null && cambio.estado !== undefined && cambio.estado !== guardado.estado;
    const cambiaObservacion = observacion !== undefined && observacion !== guardado.observacion;

    if (cambiaEstado || cambiaObservacion) {
      actualizar.push({
        matriculaId,
        ...(cambiaEstado && { estado: cambio.estado }),
        ...(cambiaObservacion && { observacion }),
      });
    }
  }

  return { crear, actualizar };
}
