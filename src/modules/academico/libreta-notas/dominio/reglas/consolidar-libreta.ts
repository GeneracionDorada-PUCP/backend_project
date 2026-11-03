import { estado_evidencia, estado_periodo, tipo_registro } from '@prisma/client';
import type {
  CursoLibretaBase,
  DatosLibretaNotas,
  EntregableLibreta,
  ResultadoEntregableLibreta,
  ResultadoPeriodoLibreta,
} from '../libreta-notas.types.js';

const ORDENES_BIMESTRES = [1, 2, 3, 4] as const;
const NIVELES_ORDINALES = ['C', 'B', 'A', 'AD'] as const;

interface EntregableCalculado extends ResultadoEntregableLibreta {
  asignacionCursoId: string;
}

export interface CursoCalculado extends CursoLibretaBase {
  periodos: ResultadoPeriodoLibreta[];
  resultadoFinal: number | string | null;
  entregables: ResultadoEntregableLibreta[];
}

/** Construye notas de curso a partir de resultados guardados, usando la ponderación de entregables. */
export function consolidarLibreta(datos: DatosLibretaNotas): CursoCalculado[] {
  const actuales = datos.periodos.find((periodo) => periodo.estado === estado_periodo.ABIERTO);
  const cursos: CursoCalculado[] = [];

  for (const curso of datos.cursos) {
    const ponderaciones = calcularPonderaciones(curso.entregables);
    const grupos = new Set(curso.entregables.map((e) => e.padreId).filter((id): id is string => id !== null));
    const porId = new Map(curso.entregables.map((e) => [e.id, e]));
    const detalle = curso.entregables.map((entregable) => {
      const ruta: string[] = [];
      let padreId = entregable.padreId;
      while (padreId) {
        const padre = porId.get(padreId);
        if (!padre) {
          break;
        }
        ruta.unshift(padre.titulo);
        padreId = padre.padreId;
      }
      return convertirEntregable(entregable, ponderaciones.get(entregable.id) ?? 0, actuales?.id ?? null,
        datos.tipoRegistro, datos.periodos.find((p) => p.id === entregable.periodoId)?.orden ?? 0,
        ruta, grupos.has(entregable.id));
    });
    const periodos = ORDENES_BIMESTRES.map((orden) =>
      consolidarPeriodo(orden, curso.entregables, detalle, datos),
    );
    cursos.push({
      ...curso,
      periodos,
      resultadoFinal: calcularResultadoFinal(periodos, datos.tipoRegistro),
      entregables: detalle.map(({ asignacionCursoId: _asignacionCursoId, ...entregable }) => entregable),
    });
  }

  return cursos;
}

function calcularPonderaciones(entregables: EntregableLibreta[]): Map<string, number> {
  const ponderaciones = new Map<string, number>();
  const recorrer = (nodos: EntregableLibreta[], pesoPadre: number, hijos: Map<string | null, EntregableLibreta[]>): void => {
    if (!nodos.length) {
      return;
    }
    const total = nodos.reduce((suma, nodo) => suma + nodo.peso, 0);
    nodos.forEach((nodo) => {
      const participacion = total > 0 ? nodo.peso / total : 1 / nodos.length;
      const pesoEfectivo = pesoPadre * participacion;
      const descendientes = hijos.get(nodo.id) ?? [];
      if (descendientes.length > 0) {
        recorrer(descendientes, pesoEfectivo, hijos);
      } else {
        ponderaciones.set(nodo.id, pesoEfectivo);
      }
    });
  };
  const porPeriodo = new Map<string, EntregableLibreta[]>();
  for (const entregable of entregables) {
    const grupo = porPeriodo.get(entregable.periodoId) ?? [];
    grupo.push(entregable);
    porPeriodo.set(entregable.periodoId, grupo);
  }
  for (const registros of porPeriodo.values()) {
    const ids = new Set(registros.map((e) => e.id));
    const hijosPeriodo = new Map<string | null, EntregableLibreta[]>();
    for (const nodo of registros) {
      const padre = nodo.padreId && ids.has(nodo.padreId) ? nodo.padreId : null;
      const grupo = hijosPeriodo.get(padre) ?? [];
      grupo.push(nodo);
      hijosPeriodo.set(padre, grupo);
    }
    recorrer(hijosPeriodo.get(null) ?? [], 1, hijosPeriodo);
  }
  return ponderaciones;
}

function convertirEntregable(
  entregable: EntregableLibreta,
  pesoEfectivo: number,
  periodoAbiertoId: string | null,
  tipoRegistro: tipo_registro | null,
  periodoOrden: number,
  grupo: string[],
  esGrupo: boolean,
): EntregableCalculado {
  const evidencia = entregable.evidencia;
  if (evidencia?.estado === estado_evidencia.EXONERADO) {
    return resultadoBase(entregable, pesoEfectivo, esGrupo, null, 'EXONERADO', periodoOrden, grupo);
  }
  if (evidencia?.estado === estado_evidencia.CALIFICADA) {
    if (tipoRegistro === tipo_registro.CUALITATIVO && evidencia.nivel) {
      return resultadoBase(entregable, pesoEfectivo, esGrupo, evidencia.nivel.nombre, 'CALIFICADO', periodoOrden, grupo);
    }
    if (tipoRegistro === tipo_registro.CUANTITATIVO && evidencia.nota !== null) {
      return resultadoBase(entregable, pesoEfectivo, esGrupo, evidencia.nota, 'CALIFICADO', periodoOrden, grupo);
    }
  }
  const pendiente = entregable.periodoId === periodoAbiertoId;
  return resultadoBase(entregable, pesoEfectivo, esGrupo, null, pendiente ? 'PENDIENTE' : 'SIN_REGISTRO', periodoOrden, grupo);
}

function resultadoBase(
  entregable: EntregableLibreta,
  pesoEfectivo: number,
  esGrupo: boolean,
  resultado: number | string | null,
  estadoResultado: ResultadoEntregableLibreta['estadoResultado'],
  periodoOrden: number,
  grupo: string[],
): EntregableCalculado {
  return {
    id: entregable.id,
    asignacionCursoId: entregable.asignacionCursoId,
    titulo: entregable.titulo,
    descripcion: entregable.descripcion,
    periodoOrden,
    grupo,
    esGrupo,
    pesoEfectivo,
    pesoComponente: entregable.peso,
    resultado,
    estadoResultado,
  };
}

function consolidarPeriodo(
  orden: number,
  registros: EntregableLibreta[],
  resultados: EntregableCalculado[],
  datos: DatosLibretaNotas,
): ResultadoPeriodoLibreta {
  const resultadosPorId = new Map(resultados.map((resultado) => [resultado.id, resultado]));
  const hojas = registros.filter((registro) => !registros.some((otro) => otro.padreId === registro.id));
  const hojasPeriodo = hojas.filter(
    (entregable) => datos.periodos.find((periodo) => periodo.id === entregable.periodoId)?.orden === orden,
  );
  const notas = hojasPeriodo.flatMap((entregable) => {
    const resultado = resultadosPorId.get(entregable.id);
    if (resultado?.estadoResultado !== 'CALIFICADO' || resultado.resultado === null) {
      return [];
    }
    const valor =
      datos.tipoRegistro === tipo_registro.CUALITATIVO
        ? datosNivelOrdinal(datos, String(resultado.resultado))
        : Number(resultado.resultado);
    return [{ valor, peso: resultado.pesoEfectivo }];
  });
  const sumaPesos = notas.reduce((suma, nota) => suma + nota.peso, 0);
  const promedio = sumaPesos > 0
    ? notas.reduce((suma, nota) => suma + nota.valor * nota.peso, 0) / sumaPesos
    : null;
  return {
    orden,
    resultado: promedio === null ? null : clasificar(promedio, datos),
    calificacionesRegistradas: notas.length,
    totalEntregables: hojasPeriodo.length,
  };
}

function datosNivelOrdinal(_datos: DatosLibretaNotas, nivel: string): number {
  const valor = NIVELES_ORDINALES.indexOf(nivel as (typeof NIVELES_ORDINALES)[number]);
  return valor < 0 ? 0 : valor;
}

function clasificar(promedio: number, datos: DatosLibretaNotas): number | string {
  if (datos.tipoRegistro === tipo_registro.CUALITATIVO) {
    const ordinal = Math.max(0, Math.min(3, Math.ceil(promedio - 0.5)));
    return NIVELES_ORDINALES[ordinal] ?? 'C';
  }
  return Number(promedio.toFixed(1));
}

function calcularResultadoFinal(
  periodos: ResultadoPeriodoLibreta[],
  tipoRegistro: tipo_registro | null,
): number | string | null {
  if (periodos.some((periodo) => periodo.resultado === null)) {
    return null;
  }
  const resultados = periodos.map((periodo) => periodo.resultado as number | string);
  if (tipoRegistro === tipo_registro.CUALITATIVO) {
    const ordinal = resultados.reduce<number>(
      (suma, resultado) => suma + NIVELES_ORDINALES.indexOf(String(resultado) as (typeof NIVELES_ORDINALES)[number]),
      0,
    ) / resultados.length;
    const nivel = Math.max(0, Math.min(3, Math.ceil(ordinal - 0.5)));
    return NIVELES_ORDINALES[nivel] ?? 'C';
  }
  return Number((resultados.reduce<number>((suma, resultado) => suma + Number(resultado), 0) / resultados.length).toFixed(1));
}
