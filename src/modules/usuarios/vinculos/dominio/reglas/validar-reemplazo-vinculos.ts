import type {
  ApoderadoDelEstudiante,
  EstudianteDelApoderado,
  VinculoConEstudiante,
} from '../tipos/vinculos.types.js';

const MENSAJE_SIN_ESTUDIANTES = 'Un apoderado con estudiantes a cargo debe conservar al menos uno.';

/**
 * Problema de quitar apoderados de un estudiante, o null si se puede: un apoderado cuyo único estudiante es
 * este se quedaría sin estudiantes a cargo, y un apoderado con estudiantes debe conservar al menos uno.
 * `mantenidos` son los apoderados que siguen vinculados tras el cambio.
 */
export function problemaAlQuitarApoderados(
  actuales: readonly ApoderadoDelEstudiante[],
  mantenidos: readonly string[],
): string | null {
  const quitado = actuales.find(
    (actual) => !mantenidos.includes(actual.apoderadoId) && actual.cantidadEstudiantes <= 1,
  );
  return quitado
    ? `Quitar a ${quitado.nombreCompleto} lo dejaría sin estudiantes a cargo: un apoderado con estudiantes debe conservar al menos uno.`
    : null;
}

/** Problema de un estudiante actual que el apoderado quita de su lista, o null si puede quitarlo. */
function problemaAlQuitar(actual: EstudianteDelApoderado): string | null {
  if (actual.otrosApoderados === 0) {
    return `Es el único apoderado de ${actual.nombreCompleto}: un estudiante debe tener al menos un apoderado.`;
  }
  return actual.esPrincipal
    ? `Es el apoderado principal de ${actual.nombreCompleto} y tiene otros apoderados: cambie el principal desde la ficha del estudiante antes de quitarlo.`
    : null;
}

/**
 * Primer problema de reemplazar los estudiantes de un apoderado, o null si se puede. Un apoderado que ya
 * tenía estudiantes conserva al menos uno; no se quita a un estudiante del que es el único apoderado ni
 * aquel donde es el principal y hay otros apoderados; y no deja de ser el principal de uno que conserva,
 * porque el estudiante quedaría sin principal (eso se cambia desde la ficha del estudiante).
 */
export function problemaEnReemplazoDeEstudiantes(
  actuales: readonly EstudianteDelApoderado[],
  nuevos: readonly VinculoConEstudiante[],
): string | null {
  if (actuales.length > 0 && nuevos.length === 0) {
    return MENSAJE_SIN_ESTUDIANTES;
  }
  const conservados = new Map(
    nuevos.flatMap((v) => (v.estudianteId ? [[v.estudianteId, v] as const] : [])),
  );
  for (const actual of actuales) {
    const conservado = conservados.get(actual.estudianteId);
    if (!conservado) {
      const problema = problemaAlQuitar(actual);
      if (problema) {
        return problema;
      }
    } else if (actual.esPrincipal && !conservado.esPrincipal) {
      return `Es el apoderado principal de ${actual.nombreCompleto}: elija otro principal desde la ficha del estudiante.`;
    }
  }
  return null;
}
