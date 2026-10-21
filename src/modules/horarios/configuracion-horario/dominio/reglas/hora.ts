/** Convierte una hora `HH:mm` en minutos desde la medianoche. */
export function convertirAMinutos(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

/** Convierte minutos desde la medianoche en una hora `HH:mm`. */
export function formatearHora(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}
