export type NivelPromocion = 'AD' | 'A' | 'B' | 'C' | 'FALTA' | 'EXONERADO';
export type SituacionPromocion =
  | 'PROMOVIDO'
  | 'REQUIERE_RECUPERACION'
  | 'PERMANECE'
  | 'PENDIENTE_VALIDACION'
  | 'NO_PROMOVIDO';

export interface CompetenciaAnual {
  competenciaId: string;
  competencia: string;
  nivel: NivelPromocion;
}

export interface AreaAnual {
  areaId: string;
  area: string;
  exonerada?: boolean;
  competencias: CompetenciaAnual[];
}

export interface DetallePromocion {
  regla: string;
  motivos: string[];
  areas: Array<AreaAnual & { requiereAtencion: boolean }>;
  determinadoPorDirector?: boolean;
  decisionManual?: 'PROMOVIDO' | 'NO_PROMOVIDO' | 'AUTOMATICO';
}

const mitadSuperior = (cantidad: number): number => Math.ceil(cantidad / 2);

/** Reglas del cierre ordinario de secundaria (RVM 048-2024-MINEDU). */
export function determinarPromocion(
  grado: number,
  areas: AreaAnual[],
  faltantes: string[] = [],
): { situacion: SituacionPromocion; detalle: DetallePromocion } {
  if (!areas.length || faltantes.length) {
    return {
      situacion: 'PENDIENTE_VALIDACION',
      detalle: {
        regla: 'Resultados anuales completos por competencia y área curricular',
        motivos: faltantes.length ? faltantes : ['No hay competencias evaluables configuradas'],
        areas: areas.map((area) => ({
          ...area,
          requiereAtencion:
            !area.exonerada &&
            area.competencias.some((c) => c.nivel === 'FALTA' || c.nivel === 'C'),
        })),
      },
    };
  }

  const esGrupoUno = [1, 3, 4].includes(grado);
  const esGrupoDos = [2, 5].includes(grado);
  if (!esGrupoUno && !esGrupoDos) {
    return {
      situacion: 'PENDIENTE_VALIDACION',
      detalle: {
        regla: 'Regla normativa no configurada para el grado',
        motivos: ['El grado no corresponde al alcance de secundaria de AC-H27'],
        areas: areas.map((area) => ({
          ...area,
          requiereAtencion:
            !area.exonerada &&
            area.competencias.some((c) => c.nivel === 'FALTA' || c.nivel === 'C'),
        })),
      },
    };
  }

  // Las áreas exoneradas no se consideran para los criterios de promoción ni permanencia
  const resumen = areas.map((area) => {
    const esExonerada =
      Boolean(area.exonerada) ||
      (area.competencias.length > 0 &&
        area.competencias.every((c) => c.nivel === 'EXONERADO'));
    const mitad = mitadSuperior(area.competencias.length);
    const conB = area.competencias.filter((item) => ['AD', 'A', 'B'].includes(item.nivel)).length;
    const conA = area.competencias.filter((item) => ['AD', 'A'].includes(item.nivel)).length;
    const conC = area.competencias.filter((item) => item.nivel === 'C').length;
    return { area, mitad, conB, conA, conC, esExonerada };
  });

  const areasEvaluables = resumen.filter((r) => !r.esExonerada);
  const areasConC = areasEvaluables.filter(({ conC, mitad }) =>
    esGrupoUno ? conC > mitad : conC >= mitad,
  );
  const esPermanencia = areasConC.length >= 4;
  const areasConA = areasEvaluables.filter(({ conA, mitad }) => conA >= mitad).length;
  const umbralA = Math.min(3, areasEvaluables.length);
  const esPromocion = esGrupoUno
    ? areasEvaluables.every(({ conB, mitad }) => conB >= mitad)
    : areasConA >= umbralA && areasEvaluables.every(({ conB, mitad }) => conB >= mitad);

  const situacion: SituacionPromocion = esPromocion
    ? 'PROMOVIDO'
    : esPermanencia
      ? 'PERMANECE'
      : 'REQUIERE_RECUPERACION';
  const regla = esGrupoUno
    ? '1.º, 3.º y 4.º: al menos B en la mitad o más de cada área evaluable; permanencia por C en más de la mitad en cuatro o más áreas.'
    : '2.º y 5.º: A o AD en la mitad o más de tres áreas evaluables y al menos B en las demás; permanencia por C en la mitad o más en cuatro o más áreas.';
  const motivos =
    situacion === 'PROMOVIDO'
      ? ['Cumple la regla de promoción aplicable al grado.']
      : situacion === 'PERMANECE'
        ? [`Presenta C en el umbral de permanencia en ${areasConC.length} áreas.`]
        : ['No cumple aún promoción ni el supuesto de permanencia; corresponde recuperación pedagógica.'];

  return {
    situacion,
    detalle: {
      regla,
      motivos,
      areas: resumen.map(({ area, conB, conA, mitad, conC, esExonerada }) => ({
        ...area,
        requiereAtencion: esExonerada
          ? false
          : esGrupoUno
            ? conB < mitad || conC > mitad
            : conB < mitad || conC >= mitad || conA < mitad,
      })),
    },
  };
}
