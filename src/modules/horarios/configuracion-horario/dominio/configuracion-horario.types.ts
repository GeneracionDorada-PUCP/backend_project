export interface RecesoHorario {
  despuesDeHora: number;
  duracionMin: number;
}

export interface FranjaGenerada {
  orden: number;
  horaInicio: string;
  horaFin: string;
  horaInicioMinutos: number;
  horaFinMinutos: number;
}

export interface ParametrosHorario {
  horaInicio: string;
  duracionHoraMin: number;
  cantidadHoras: number;
  recesos: RecesoHorario[];
}

/** Genera las horas pedagógicas de forma encadenada y valida sus límites. */
export function generarFranjas(parametros: ParametrosHorario): FranjaGenerada[] {
  if (!Number.isInteger(parametros.duracionHoraMin) || parametros.duracionHoraMin <= 0) {
    throw new Error('La duración de la hora pedagógica debe ser mayor que 0 minutos.');
  }
  if (!Number.isInteger(parametros.cantidadHoras) || parametros.cantidadHoras <= 0) {
    throw new Error('La cantidad de horas pedagógicas debe ser mayor que 0.');
  }
  const inicio = convertirAMinutos(parametros.horaInicio);
  const recesos = new Map<number, number>();
  for (const receso of parametros.recesos) {
    if (receso.despuesDeHora < 1 || receso.despuesDeHora >= parametros.cantidadHoras) {
      throw new Error(
        `El receso debe ir después de una hora pedagógica entre 1 y ${parametros.cantidadHoras - 1}.`,
      );
    }
    if (recesos.has(receso.despuesDeHora)) {
      throw new Error(`Ya existe un receso después de la hora pedagógica ${receso.despuesDeHora}.`);
    }
    if (!Number.isInteger(receso.duracionMin) || receso.duracionMin <= 0) {
      throw new Error('La duración del receso debe ser mayor que 0 minutos.');
    }
    recesos.set(receso.despuesDeHora, receso.duracionMin);
  }
  const franjas: FranjaGenerada[] = [];
  let cursor = inicio;
  for (let orden = 1; orden <= parametros.cantidadHoras; orden += 1) {
    const fin = cursor + parametros.duracionHoraMin;
    if (fin > 1439) {
      throw new Error(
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

export function convertirAMinutos(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

export function formatearHora(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}
