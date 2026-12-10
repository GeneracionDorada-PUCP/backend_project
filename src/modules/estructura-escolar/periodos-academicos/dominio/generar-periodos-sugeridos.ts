import { estado_periodo } from './periodo-academico.types.js';

export interface PeriodoSugerido {
  orden: number;
  fecha_inicio: Date;
  fecha_fin: Date;
  estado: estado_periodo;
  fecha_cierre: null;
}

/**
 * Genera el calendario sugerido de periodos académicos (bimestres, trimestres o semestres)
 * distribuidos proporcionalmente con semanas de descanso entre ellos, todos en estado POR_ABRIR.
 */
export function generarPeriodosSugeridos(
  fechaInicio: Date | string,
  fechaFin: Date | string,
  modalidad: string,
): PeriodoSugerido[] {
  const fechaIso = (f: Date | string) =>
    f instanceof Date ? f.toISOString().slice(0, 10) : f.slice(0, 10);
  const inicioAnio = new Date(`${fechaIso(fechaInicio)}T00:00:00.000Z`);
  const finAnio = new Date(`${fechaIso(fechaFin)}T00:00:00.000Z`);

  const cantidadPorModalidad: Record<string, number> = {
    BIMESTRE: 4,
    TRIMESTRE: 3,
    SEMESTRE: 2,
  };
  const cantidad = cantidadPorModalidad[modalidad] ?? 4;
  const dias = Math.floor((finAnio.getTime() - inicioAnio.getTime()) / 86400000) + 1;
  const descanso = 7;
  const duracion = Math.floor((dias - descanso * (cantidad - 1)) / cantidad);

  let cursor = new Date(inicioAnio);
  return Array.from({ length: cantidad }, (_, indice) => {
    const orden = indice + 1;
    const inicio = new Date(cursor);
    const fin =
      indice === cantidad - 1
        ? new Date(finAnio)
        : new Date(inicio.getTime() + (duracion - 1) * 86400000);
    cursor = new Date(fin.getTime() + (descanso + 1) * 86400000);

    return {
      orden,
      fecha_inicio: inicio,
      fecha_fin: fin,
      estado: estado_periodo.POR_ABRIR,
      fecha_cierre: null,
    };
  });
}
