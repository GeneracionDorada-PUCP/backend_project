import { AsignacionCursoEntity } from '../../../armado-horarios/dominio/modelo/asignacion-curso.entity.js';
import { BloqueHorarioEntity } from '../../../armado-horarios/dominio/modelo/bloque-horario.entity.js';
import { DIAS_LECTIVOS, DiaSemana } from '../../../armado-horarios/dominio/modelo/dia-semana.js';
import type { Jornada } from '../../../armado-horarios/dominio/modelo/jornada.js';
import { ConstructorMatriz } from '../../../armado-horarios/dominio/reglas/constructor-matriz.js';
import type { AulaBase } from '../../../armado-horarios/dominio/tipos/consultas.types.js';
import type { CeldaMatriz } from '../../../armado-horarios/dominio/tipos/matriz.types.js';
import type {
  CeldaMiHorario,
  ClaseDelDocente,
  FilaMiHorario,
  MatrizMiHorario,
} from '../tipos/mi-horario.types.js';
import { TipoCelda } from '../../../armado-horarios/dominio/modelo/tipo-celda.js';
import { TipoFila } from '../../../armado-horarios/dominio/modelo/tipo-fila.js';

/** Identificador de docente que se pasa al armador de matrices; la matriz del docente no lo usa. */
const DOCENTE_NO_USADO = 'docente';

/**
 * @description Arma la matriz semanal de un docente a partir de sus clases en varias secciones.
 * Construye con la regla del armado la matriz de cada sección (así una clase de varios bloques
 * seguidos es una sola celda, aunque cruce el receso) y las junta. Un docente no puede estar en
 * dos secciones a la vez, así que las celdas no chocan; si un dato cargado a mano lo hiciera, gana
 * la primera sección y no se lanza ningún error.
 */
export class ConstructorMiHorario {
  private readonly constructorMatriz = new ConstructorMatriz();

  construir(clases: readonly ClaseDelDocente[], jornada: Jornada): MatrizMiHorario {
    const porSeccion = this.agruparPorSeccion(clases);
    const base = this.constructorMatriz.construir([], jornada);
    const filas: FilaMiHorario[] = base.filas.map((fila) =>
      fila.tipo === TipoFila.RECESO ? fila : { ...fila, celdas: this.celdasVacias() },
    );

    for (const [seccionId, clasesDeLaSeccion] of porSeccion) {
      const matriz = this.constructorMatriz.construir(
        clasesDeLaSeccion.map((clase) => this.aAsignacion(clase)),
        jornada,
        {
          aulaBase: this.aulaBaseDe(clasesDeLaSeccion),
          nombresEspacios: this.nombresDeEspacios(clasesDeLaSeccion),
        },
      );
      matriz.filas.forEach((fila, indice) => this.mezclarFila(filas[indice], fila, seccionId));
    }

    return { filas };
  }

  private agruparPorSeccion(
    clases: readonly ClaseDelDocente[],
  ): Map<string, readonly ClaseDelDocente[]> {
    const grupos = new Map<string, ClaseDelDocente[]>();
    for (const clase of clases) {
      grupos.set(clase.seccionId, [...(grupos.get(clase.seccionId) ?? []), clase]);
    }
    return grupos;
  }

  private aAsignacion(clase: ClaseDelDocente): AsignacionCursoEntity {
    const bloques = clase.bloques.map(
      (b) => new BloqueHorarioEntity(b.dia, b.franjaId, undefined, b.espacio?.id ?? null),
    );
    return new AsignacionCursoEntity(clase.componenteId, DOCENTE_NO_USADO, bloques);
  }

  private aulaBaseDe(clases: readonly ClaseDelDocente[]): AulaBase | null {
    const aula = clases.find((clase) => clase.aulaBase)?.aulaBase;
    return aula ? { ...aula, capacidad: 0 } : null;
  }

  private nombresDeEspacios(clases: readonly ClaseDelDocente[]): Map<string, string> {
    const nombres = new Map<string, string>();
    for (const bloque of clases.flatMap((clase) => clase.bloques)) {
      if (bloque.espacio) {
        nombres.set(bloque.espacio.id, bloque.espacio.nombre);
      }
    }
    return nombres;
  }

  private celdasVacias(): Record<DiaSemana, CeldaMiHorario> {
    const celdas = {} as Record<DiaSemana, CeldaMiHorario>;
    for (const dia of DIAS_LECTIVOS) {
      celdas[dia] = { tipo: TipoCelda.VACIA };
    }
    return celdas;
  }

  /** Copia a la fila acumulada las celdas con clase de la fila de la sección, si siguen libres. */
  private mezclarFila(
    destino: FilaMiHorario,
    origen: { tipo: string; celdas?: Record<DiaSemana, CeldaMatriz> },
    seccionId: string,
  ): void {
    if (destino.tipo !== TipoFila.FRANJA || !origen.celdas) {
      return;
    }
    for (const dia of DIAS_LECTIVOS) {
      const celda = origen.celdas[dia];
      if (celda.tipo !== TipoCelda.VACIA && destino.celdas[dia].tipo === TipoCelda.VACIA) {
        destino.celdas[dia] = this.aCeldaDelDocente(celda, seccionId);
      }
    }
  }

  private aCeldaDelDocente(
    celda: Exclude<CeldaMatriz, { tipo: TipoCelda.VACIA }>,
    seccionId: string,
  ): CeldaMiHorario {
    const base = {
      componenteId: celda.componenteId,
      seccionId,
      ...(celda.espacio ? { espacio: celda.espacio } : {}),
    };
    return celda.tipo === TipoCelda.INICIO
      ? { tipo: TipoCelda.INICIO, ...base, alto: celda.alto }
      : { tipo: TipoCelda.CONTINUACION, ...base };
  }
}
