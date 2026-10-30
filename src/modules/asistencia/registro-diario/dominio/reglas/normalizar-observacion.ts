/**
 * Recorta la observación y trata el texto vacío o solo de espacios como ausencia de observación,
 * para que se guarde `null` en lugar de una cadena en blanco.
 */
export function normalizarObservacion(texto: string | null | undefined): string | null {
  const recortado = texto?.trim();
  return recortado ? recortado : null;
}
