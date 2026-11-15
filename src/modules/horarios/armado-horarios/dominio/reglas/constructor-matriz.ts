import { AgrupadorSesiones } from './agrupador-sesiones.js';
import type { AsignacionCursoEntity } from '../modelo/asignacion-curso.entity.js';
import { claveCelda } from '../modelo/bloque-horario.entity.js';
import { DIAS_LECTIVOS, DiaSemana } from '../modelo/dia-semana.js';
import { sumarMinutos } from './hora.js';
import type { Franja } from '../tipos/horario.types.js';
import type { Jornada } from '../modelo/jornada.js';
import type { CeldaMatriz, FilaMatriz, Matriz } from '../tipos/matriz.types.js';
import { TipoCelda } from '../modelo/tipo-celda.js';
import { TipoFila } from '../modelo/tipo-fila.js';

/**
 * @description Arma la matriz semanal de un horario: una fila por franja, con una celda por día,
 * y una fila de receso después de la franja que indique la jornada. Las clases de varias franjas
 * aparecen como una celda de inicio con su alto y celdas de continuación debajo.
 */
export class ConstructorMatriz {
  private readonly agrupador = new AgrupadorSesiones();

  construir(asignaciones: readonly AsignacionCursoEntity[], jornada: Jornada): Matriz {
    const celdasPorClave = this.indexarCeldas(asignaciones, jornada);
    const filas: FilaMatriz[] = [];

    for (const franja of jornada.franjas) {
      filas.push({
        tipo: TipoFila.FRANJA,
        franja,
        celdas: this.celdasDeLaFranja(franja, celdasPorClave),
      });

      const receso = jornada.recesoDespuesDe(franja.orden);
      if (receso) {
        filas.push({
          tipo: TipoFila.RECESO,
          despuesDeHora: receso.despuesDeHora,
          horaInicio: franja.horaFin,
          horaFin: sumarMinutos(franja.horaFin, receso.duracionMin),
          duracionMin: receso.duracionMin,
        });
      }
    }

    return { filas };
  }

  private indexarCeldas(
    asignaciones: readonly AsignacionCursoEntity[],
    jornada: Jornada,
  ): Map<string, CeldaMatriz> {
    const celdas = new Map<string, CeldaMatriz>();

    for (const sesion of this.agrupador.agrupar(asignaciones, jornada)) {
      sesion.franjaIds.forEach((franjaId, indice) => {
        const base = { componenteId: sesion.componenteId, docenteId: sesion.docenteId };
        celdas.set(
          claveCelda(sesion.dia, franjaId),
          indice === 0
            ? { tipo: TipoCelda.INICIO, ...base, alto: sesion.franjaIds.length }
            : { tipo: TipoCelda.CONTINUACION, ...base },
        );
      });
    }

    return celdas;
  }

  private celdasDeLaFranja(
    franja: Franja,
    celdasPorClave: ReadonlyMap<string, CeldaMatriz>,
  ): Record<DiaSemana, CeldaMatriz> {
    const celdas = {} as Record<DiaSemana, CeldaMatriz>;
    for (const dia of DIAS_LECTIVOS) {
      celdas[dia] = celdasPorClave.get(claveCelda(dia, franja.id)) ?? { tipo: TipoCelda.VACIA };
    }
    return celdas;
  }
}
