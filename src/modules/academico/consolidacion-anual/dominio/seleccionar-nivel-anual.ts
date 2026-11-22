export type EstadoNotaAnual =
  | 'CALIFICADO'
  | 'PENDIENTE'
  | 'NO_VERIFICABLE'
  | 'EXONERADO_SIN_NOTA'
  | 'NO_TRABAJADA'
  | 'SIN_REGISTRO';

export interface NotaPeriodoAnual {
  orden: number;
  estado: EstadoNotaAnual;
  nivel: string | null;
  valorOrdinal: number | null;
}

export function competenciasUnicas<T extends { id: string }>(competencias: T[]): T[] {
  return [...new Map(competencias.map((competencia) => [competencia.id, competencia])).values()];
}

export function coberturaAnualSuficiente(notas: NotaPeriodoAnual[]): boolean {
  return (
    new Set(
      notas
        .filter(
          (nota) =>
            nota.estado === 'CALIFICADO' &&
            nota.nivel !== null &&
            ['AD', 'A', 'B', 'C'].includes(nota.nivel),
        )
        .map((nota) => nota.orden),
    ).size >= 2
  );
}

export function exoneracionCubreAnio(
  exoneracion: {
    estado: string;
    alcance: string;
    areaCurricularId: string;
    competenciaId: string | null;
    fechaInicio: string;
    fechaFin: string | null;
  },
  competencia: { id: string; areaCurricularId: string },
  anio: { fechaInicio: string; fechaFin: string },
): boolean {
  const aplicaCompetencia =
    exoneracion.alcance === 'COMPETENCIA' && exoneracion.competenciaId === competencia.id;
  const aplicaArea =
    exoneracion.alcance === 'AREA' && exoneracion.areaCurricularId === competencia.areaCurricularId;
  return (
    exoneracion.estado === 'AUTORIZADA' &&
    (aplicaCompetencia || aplicaArea) &&
    exoneracion.fechaInicio.slice(0, 10) <= anio.fechaInicio.slice(0, 10) &&
    (exoneracion.fechaFin === null ||
      exoneracion.fechaFin.slice(0, 10) >= anio.fechaFin.slice(0, 10))
  );
}

export type SeleccionAnual =
  | { nivel: string; valorOrdinal: number; periodoOrigen: number }
  | { bloqueo: string; periodo: number | null };

/**
 * Selecciona el último nivel oficial válido por orden académico. Los periodos explícitamente
 * NO_TRABAJADA o exonerados se omiten; un periodo trabajado sin resultado válido bloquea el
 * cierre para evitar arrastrar silenciosamente una nota anterior. Los bimestres sin registro
 * se omiten cuando la cobertura mÃ­nima de dos bimestres vÃ¡lidos se cumple.
 */
export function seleccionarNivelAnual(
  notas: NotaPeriodoAnual[],
  ordenesPeriodos: number[] = notas.map((nota) => nota.orden),
): SeleccionAnual {
  const notasPorOrden = new Map(notas.map((nota) => [nota.orden, nota]));
  for (const orden of [...ordenesPeriodos].sort((a, b) => b - a)) {
    const nota = notasPorOrden.get(orden);
    if (!nota || nota.estado === 'SIN_REGISTRO') {
      // La cobertura anual se basa en bimestres efectivamente trabajados. Un bimestre
      // sin registro no invalida la consolidacion si existen al menos dos niveles
      // validos en bimestres diferentes; la regla de cobertura lo verifica aparte.
      continue;
    }
    if (nota.estado === 'CALIFICADO' && nota.nivel && nota.valorOrdinal !== null) {
      return ['AD', 'A', 'B', 'C'].includes(nota.nivel)
        ? { nivel: nota.nivel, valorOrdinal: nota.valorOrdinal, periodoOrigen: orden }
        : { bloqueo: 'NIVEL_FUERA_ESCALA', periodo: orden };
    }
    if (nota.estado === 'NO_TRABAJADA' || nota.estado === 'EXONERADO_SIN_NOTA') {
      continue;
    }
    if (nota.estado === 'PENDIENTE' || nota.estado === 'NO_VERIFICABLE') {
      return { bloqueo: 'ULTIMO_PERIODO_PENDIENTE', periodo: orden };
    }
    return { bloqueo: 'RESULTADO_CALIFICADO_SIN_NIVEL', periodo: orden };
  }
  return { bloqueo: 'SIN_NIVEL_VALIDO', periodo: null };
}
