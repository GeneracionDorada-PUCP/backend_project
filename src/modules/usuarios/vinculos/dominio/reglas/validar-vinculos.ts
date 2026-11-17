import type { VinculoConApoderado, VinculoConEstudiante } from '../tipos/vinculos.types.js';

const MENSAJE_SIN_APODERADOS = 'Debe indicar al menos un apoderado';
const MENSAJE_PRINCIPAL = 'Debe haber exactamente un apoderado principal';
const MENSAJE_APODERADO_AMBIGUO = 'Cada apoderado debe ser uno existente o uno nuevo';
const MENSAJE_ESTUDIANTE_AMBIGUO = 'Cada estudiante debe ser uno existente o uno nuevo';
const MENSAJE_APODERADO_REPETIDO = 'Un apoderado no puede repetirse';
const MENSAJE_ESTUDIANTE_REPETIDO = 'Un estudiante no puede repetirse';
const MENSAJE_DNI_REPETIDO = 'Dos personas nuevas no pueden tener el mismo DNI';
const MENSAJE_CORREO_REPETIDO = 'Dos apoderados nuevos no pueden tener el mismo correo de acceso';

/** Verdadero si hay un valor repetido; ignora los vacíos. */
function hayRepetidos(valores: readonly (string | undefined)[]): boolean {
  const presentes = valores.filter((valor): valor is string => Boolean(valor));
  return new Set(presentes).size !== presentes.length;
}

/** Verdadero si exactamente uno de los dos está presente. */
function esUnoSolo(existente: string | undefined, nuevo: object | undefined): boolean {
  return (existente !== undefined) !== (nuevo !== undefined);
}

/**
 * Primer problema de los apoderados de un estudiante, o null si están bien: al menos uno, cada uno existente
 * o nuevo, un solo principal, sin repetir existentes y sin DNI ni correo de acceso repetidos entre los
 * nuevos. No consulta la base: eso lo hace el servicio.
 */
export function problemaEnVinculosConApoderados(
  vinculos: readonly VinculoConApoderado[],
): string | null {
  if (vinculos.length === 0) {
    return MENSAJE_SIN_APODERADOS;
  }
  if (vinculos.some((v) => !esUnoSolo(v.apoderadoId, v.nuevo))) {
    return MENSAJE_APODERADO_AMBIGUO;
  }
  if (vinculos.filter((v) => v.esPrincipal).length !== 1) {
    return MENSAJE_PRINCIPAL;
  }
  if (hayRepetidos(vinculos.map((v) => v.apoderadoId))) {
    return MENSAJE_APODERADO_REPETIDO;
  }
  if (hayRepetidos(vinculos.map((v) => v.nuevo?.dni))) {
    return MENSAJE_DNI_REPETIDO;
  }
  if (hayRepetidos(vinculos.map((v) => v.nuevo?.correoAcceso.trim().toLowerCase()))) {
    return MENSAJE_CORREO_REPETIDO;
  }
  return null;
}

/**
 * Primer problema de los estudiantes a cargo de un apoderado, o null si están bien (son opcionales): cada
 * uno existente o nuevo, sin repetir existentes y sin DNI repetido entre los nuevos.
 */
export function problemaEnVinculosConEstudiantes(
  vinculos: readonly VinculoConEstudiante[],
): string | null {
  if (vinculos.some((v) => !esUnoSolo(v.estudianteId, v.nuevo))) {
    return MENSAJE_ESTUDIANTE_AMBIGUO;
  }
  if (hayRepetidos(vinculos.map((v) => v.estudianteId))) {
    return MENSAJE_ESTUDIANTE_REPETIDO;
  }
  if (hayRepetidos(vinculos.map((v) => v.nuevo?.dni))) {
    return MENSAJE_DNI_REPETIDO;
  }
  return null;
}
