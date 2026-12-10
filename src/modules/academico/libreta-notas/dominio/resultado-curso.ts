import { Prisma, estado_entregable, tipo_registro } from '@prisma/client';
import {
  formatearNotaCuantitativa,
  ordinalDeNivel,
  resolverNivelCualitativo,
} from '../../consolidacion-notas/dominio/consolidacion-notas.js';
import type { ResultadoCoberturaExoneracion } from '../../exoneraciones/dominio/exoneracion.types.js';
import type { EstadoCeldaLibreta, HojaLibreta, UnidadLibreta } from './libreta-notas.types.js';

/**
 * Reglas de la libreta para el resultado de un curso (AC-H07, criterios 4 a 6). El resultado por
 * bimestre pondera los entregables hoja del curso con sus pesos; es distinto del promedio oficial
 * por competencia de A3, que la libreta solo lee. Un resultado incompleto nunca se muestra como
 * nota: faltando una hoja exigida, el bimestre queda pendiente o vacío.
 *
 * @author Sergio Ingunza (A4/A5)
 * @since 2026-11-03
 */

/** Entregable del curso en un bimestre, con el resultado registrado para el estudiante. */
export interface NodoCursoLibreta {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: estado_entregable;
  pesoComponente: number;
  fechaLimite: Date | null;
  padreId: string | null;
  /** Falso cuando tiene hijos vigentes, aunque sean borradores. */
  esHoja: boolean;
  competencia: { id: string; nombre: string } | null;
  /** Todas las competencias que evalúa; la primera es la principal. */
  competencias?: { id: string; nombre: string }[];
  cobertura: ResultadoCoberturaExoneracion;
  calificada: boolean;
  nota: Prisma.Decimal | null;
  nivel: string | null;
}

export interface ResultadoBimestreCurso {
  estado: EstadoCeldaLibreta;
  /** Valor exacto para el promedio final; no se devuelve al frontend. */
  valor: Prisma.Decimal | null;
  resultado: string | null;
  calificados: number;
  exigidos: number;
  unidades: UnidadLibreta[];
}

interface Evaluacion {
  valor: Prisma.Decimal | null;
  /** El nodo no aporta al curso: exoneración válida o sin hojas publicadas. */
  excluido: boolean;
  incompleto: boolean;
}

/** Calcula el resultado del curso en un bimestre. */
export function calcularResultadoBimestre(
  nodos: NodoCursoLibreta[],
  tipoRegistro: tipo_registro,
  bimestreEnCurso: boolean,
): ResultadoBimestreCurso {
  const visibles = nodos.filter((nodo) => nodo.estado !== estado_entregable.BORRADOR);
  const ids = new Set(visibles.map((nodo) => nodo.id));
  const hijos = new Map<string | null, NodoCursoLibreta[]>();
  for (const nodo of visibles) {
    const padre = nodo.padreId && ids.has(nodo.padreId) ? nodo.padreId : null;
    hijos.set(padre, [...(hijos.get(padre) ?? []), nodo]);
  }

  const memoria = new Map<string, Evaluacion>();
  const evaluar = (nodo: NodoCursoLibreta): Evaluacion => {
    const previa = memoria.get(nodo.id);
    if (previa) {
      return previa;
    }
    const descendientes = hijos.get(nodo.id) ?? [];
    const evaluacion = descendientes.length
      ? combinar(descendientes.map((hijo) => ({ peso: hijo.pesoComponente, ...evaluar(hijo) })))
      : evaluarHoja(nodo, tipoRegistro);
    memoria.set(nodo.id, evaluacion);
    return evaluacion;
  };

  const raices = hijos.get(null) ?? [];
  const total = combinar(raices.map((raiz) => ({ peso: raiz.pesoComponente, ...evaluar(raiz) })));
  const hojas = visibles.filter((nodo) => nodo.esHoja);
  const celdas = hojas.map((nodo) => celdaDeHoja(nodo, tipoRegistro, bimestreEnCurso));
  const faltante: EstadoCeldaLibreta = bimestreEnCurso ? 'PENDIENTE' : 'VACIO';

  let estado: EstadoCeldaLibreta = 'CALIFICADO';
  if (!hojas.length) {
    estado = 'VACIO';
  } else if (total.incompleto) {
    estado = faltante;
  } else if (total.excluido) {
    estado = 'EXONERADO';
  }

  return {
    estado,
    valor: estado === 'CALIFICADO' ? total.valor : null,
    resultado: estado === 'CALIFICADO' ? formatear(total.valor, tipoRegistro) : null,
    calificados: celdas.filter((celda) => celda.estadoResultado === 'CALIFICADO').length,
    exigidos: celdas.filter((celda) => celda.estadoResultado !== 'EXONERADO').length,
    unidades: agruparPorUnidad(visibles, celdas, (id) => {
      const nodo = visibles.find((item) => item.id === id);
      return nodo ? formatear(evaluar(nodo).valor, tipoRegistro) : null;
    }),
  };
}

/**
 * Calificación final del curso: promedio de los bimestres, solo con todos calificados. Un
 * bimestre exonerado o incompleto deja la celda vacía (AC-H07, criterio 5).
 */
export function calcularCalificacionFinal(
  bimestres: Pick<ResultadoBimestreCurso, 'estado' | 'valor'>[],
  tipoRegistro: tipo_registro,
): string | null {
  if (!bimestres.length || bimestres.some((bimestre) => bimestre.estado !== 'CALIFICADO')) {
    return null;
  }
  const suma = bimestres.reduce(
    (total, bimestre) => total.plus(bimestre.valor ?? 0),
    new Prisma.Decimal(0),
  );
  return formatear(suma.div(bimestres.length), tipoRegistro);
}

function evaluarHoja(nodo: NodoCursoLibreta, tipoRegistro: tipo_registro): Evaluacion {
  if (!nodo.esHoja || nodo.cobertura === 'APLICA') {
    return { valor: null, excluido: true, incompleto: false };
  }
  if (nodo.cobertura === 'NO_VERIFICABLE' || !nodo.calificada) {
    return { valor: null, excluido: false, incompleto: true };
  }
  const valor = valorNumerico(nodo, tipoRegistro);
  return { valor, excluido: false, incompleto: valor === null };
}

function valorNumerico(
  nodo: Pick<NodoCursoLibreta, 'nota' | 'nivel'>,
  tipoRegistro: tipo_registro,
): Prisma.Decimal | null {
  if (tipoRegistro === tipo_registro.CUANTITATIVO) {
    return nodo.nota;
  }
  const ordinal = nodo.nivel ? ordinalDeNivel(nodo.nivel) : null;
  return ordinal === null ? null : new Prisma.Decimal(ordinal);
}

/** Pondera a los hermanos que aportan; sin pesos configurados, todos valen lo mismo. */
function combinar(partes: (Evaluacion & { peso: number })[]): Evaluacion {
  if (partes.some((parte) => parte.incompleto)) {
    return { valor: null, excluido: false, incompleto: true };
  }
  const aportan = partes.filter((parte) => !parte.excluido);
  if (!aportan.length) {
    return { valor: null, excluido: true, incompleto: false };
  }
  const sumaPesos = aportan.reduce((suma, parte) => suma + parte.peso, 0);
  const valor = aportan.reduce((total, parte) => {
    const peso = sumaPesos > 0 ? parte.peso : 1;
    return total.plus(new Prisma.Decimal(parte.valor ?? 0).times(peso));
  }, new Prisma.Decimal(0));
  return {
    valor: valor.div(sumaPesos > 0 ? sumaPesos : aportan.length),
    excluido: false,
    incompleto: false,
  };
}

function formatear(valor: Prisma.Decimal | null, tipoRegistro: tipo_registro): string | null {
  if (valor === null) {
    return null;
  }
  return tipoRegistro === tipo_registro.CUANTITATIVO
    ? formatearNotaCuantitativa(valor)
    : resolverNivelCualitativo(valor).nombre;
}

function celdaDeHoja(
  nodo: NodoCursoLibreta,
  tipoRegistro: tipo_registro,
  bimestreEnCurso: boolean,
): HojaLibreta & { padreId: string | null } {
  let estadoResultado: EstadoCeldaLibreta = bimestreEnCurso ? 'PENDIENTE' : 'VACIO';
  let resultado: string | null = null;
  if (nodo.cobertura === 'APLICA') {
    estadoResultado = 'EXONERADO';
  } else if (nodo.cobertura === 'NO_VERIFICABLE') {
    estadoResultado = 'NO_VERIFICABLE';
  } else if (nodo.calificada) {
    estadoResultado = 'CALIFICADO';
    resultado =
      tipoRegistro === tipo_registro.CUANTITATIVO
        ? nodo.nota
          ? formatearNotaCuantitativa(nodo.nota)
          : null
        : nodo.nivel;
  }
  return {
    id: nodo.id,
    titulo: nodo.titulo,
    descripcion: nodo.descripcion,
    estado: nodo.estado,
    pesoComponente: nodo.pesoComponente,
    fechaLimite: nodo.fechaLimite,
    competencia: nodo.competencia,
    ...(nodo.competencias ? { competencias: nodo.competencias } : {}),
    unidad: null,
    estadoResultado,
    resultado,
    padreId: nodo.padreId,
  };
}

function agruparPorUnidad(
  visibles: NodoCursoLibreta[],
  celdas: (HojaLibreta & { padreId: string | null })[],
  resultadoDe: (id: string) => string | null,
): UnidadLibreta[] {
  const celdasMap = new Map<string, HojaLibreta>();
  for (const c of celdas) {
    const { padreId: _p, ...hoja } = c;
    celdasMap.set(c.id, hoja);
  }

  const idsVisibles = new Set(visibles.map((v) => v.id));

  function construirUnidad(padreId: string | null): UnidadLibreta {
    const padre = padreId ? visibles.find((n) => n.id === padreId) : null;
    const hijos = visibles.filter((n) => {
      const p = n.padreId && idsVisibles.has(n.padreId) ? n.padreId : null;
      return p === padreId;
    });

    const hojas: HojaLibreta[] = hijos
      .filter((h) => h.esHoja && celdasMap.has(h.id))
      .map((h) => ({
        ...celdasMap.get(h.id)!,
        unidad: padre?.titulo ?? null,
      }));

    const subunidades: UnidadLibreta[] =
      padreId !== null ? hijos.filter((h) => !h.esHoja).map((sub) => construirUnidad(sub.id)) : [];

    return {
      id: padreId,
      titulo: padre?.titulo ?? 'Entregables sin unidad',
      descripcion: padre?.descripcion ?? null,
      pesoComponente: padre?.pesoComponente ?? null,
      padreId: padre?.padreId ?? null,
      resultado: padreId ? resultadoDe(padreId) : null,
      subunidades,
      hojas,
    };
  }

  const raicesAgrupadores = visibles.filter((n) => {
    const padreValido = n.padreId && idsVisibles.has(n.padreId);
    return !n.esHoja && !padreValido;
  });

  const unidades: UnidadLibreta[] = raicesAgrupadores.map((r) => construirUnidad(r.id));

  const sinUnidad = construirUnidad(null);
  if (sinUnidad.hojas.length > 0) {
    unidades.push(sinUnidad);
  }

  return unidades;
}
