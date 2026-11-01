/**
 * Indica si el texto es una fecha `AAAA-MM-DD` que existe en el calendario. Otras funciones de fechas,
 * como `esDiaLectivo`, no validan su entrada: un texto que no sea una fecha lo tratarían como una fecha
 * cualquiera. Se exige el formato exacto, sin hora ni espacios, y que el día exista (rechaza
 * `2026-02-30` y el 29 de febrero de un año no bisiesto).
 */
export function esFechaReal(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return false;
  }
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const instante = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    instante.getUTCFullYear() === anio &&
    instante.getUTCMonth() === mes - 1 &&
    instante.getUTCDate() === dia
  );
}
