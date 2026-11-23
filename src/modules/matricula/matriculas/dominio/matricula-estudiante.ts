/**
 * @description Acción de matrícula disponible para un estudiante ya registrado, según los años
 * abiertos (en curso y por abrir) en los que ya tiene una matrícula vigente:
 *
 * - INICIAR: no tiene matrícula vigente en ningún año abierto.
 * - AGREGAR: ya tiene una matrícula en curso y puede agregar la del otro año abierto.
 * - COMPLETA: ya tiene matrícula en todos los años abiertos; no hay nada que agregar.
 */
export enum AccionMatriculaEstudiante {
  INICIAR = 'INICIAR',
  AGREGAR = 'AGREGAR',
  COMPLETA = 'COMPLETA',
}

/**
 * Decide qué botón de matrícula corresponde al estudiante
 *
 * @param aniosAbiertos ids de los años escolares en curso o por abrir
 * @param aniosConMatricula ids de los años en los que el estudiante ya tiene matrícula vigente
 */
export function decidirAccionMatricula(
  aniosAbiertos: string[],
  aniosConMatricula: string[],
): AccionMatriculaEstudiante {
  const conMatricula = new Set(aniosConMatricula);
  const pendientes = aniosAbiertos.filter((id) => !conMatricula.has(id));
  if (pendientes.length === 0) {
    return AccionMatriculaEstudiante.COMPLETA;
  }
  const tieneAlguna = aniosAbiertos.some((id) => conMatricula.has(id));
  return tieneAlguna ? AccionMatriculaEstudiante.AGREGAR : AccionMatriculaEstudiante.INICIAR;
}
