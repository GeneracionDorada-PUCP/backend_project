/**
 * @author Equipo Administración
 * @date 2026-11-27
 * @description Periodo de matrícula del año escolar: rango de fechas en que las familias pueden
 * iniciar la matrícula o inscribir a un estudiante nuevo. Lo registra el Director al configurar
 * el año escolar.
 */

/** Fechas del periodo tal como las guarda Prisma (columnas `date`, a medianoche UTC). */
export interface FechasPeriodoMatricula {
  fecha_inicio_matricula: Date | null;
  fecha_fin_matricula: Date | null;
}

export interface EvaluacionPeriodoMatricula {
  /** La familia puede iniciar la matrícula hoy. */
  abierto: boolean;
  /** Explicación para la familia cuando el periodo no está abierto. */
  motivo: string | null;
}

/** Fecha `date` de Prisma en formato DD/MM/AAAA. */
export function formatearFechaPeriodo(fecha: Date): string {
  const [anio, mes, dia] = fecha.toISOString().slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

/**
 * Indica si hoy está dentro del periodo de matrícula. Un año sin periodo registrado (los creados
 * antes de esta regla) no restringe la matrícula.
 *
 * @param anio año escolar con su periodo y su número
 * @param hoy fecha actual sin hora (UTC)
 */
export function evaluarPeriodoMatricula(
  anio: FechasPeriodoMatricula & { anio: number },
  hoy: Date,
): EvaluacionPeriodoMatricula {
  const inicio = anio.fecha_inicio_matricula;
  const fin = anio.fecha_fin_matricula;
  if (!inicio || !fin) {
    return { abierto: true, motivo: null };
  }
  const rango = `del ${formatearFechaPeriodo(inicio)} al ${formatearFechaPeriodo(fin)}`;
  if (hoy.getTime() < inicio.getTime()) {
    return {
      abierto: false,
      motivo: `La matrícula ${anio.anio} aún no empieza; se realiza ${rango}`,
    };
  }
  if (hoy.getTime() > fin.getTime()) {
    return {
      abierto: false,
      motivo: `El periodo de matrícula ${anio.anio} terminó; se realizó ${rango}`,
    };
  }
  return { abierto: true, motivo: null };
}
