import type { AsignacionCursoEntity } from '../modelo/asignacion-curso.entity.js';
import { DIAS_LECTIVOS, DiaSemana } from '../modelo/dia-semana.js';
import type { Sesion } from '../tipos/horario.types.js';
import type { Jornada } from '../modelo/jornada.js';

interface FranjaConOrden {
  franjaId: string;
  orden: number;
  espacioId: string | null;
}

/**
 * @description Junta los bloques de cada curso en sesiones: bloques del mismo día con franjas
 * consecutivas forman una sola clase. Los recesos no cortan una sesión.
 */
export class AgrupadorSesiones {
  agrupar(asignaciones: readonly AsignacionCursoEntity[], jornada: Jornada): Sesion[] {
    const sesiones: Array<Sesion & { ordenInicio: number }> = [];

    for (const asignacion of asignaciones) {
      for (const dia of DIAS_LECTIVOS) {
        const franjas = this.franjasDelDia(asignacion, dia, jornada);
        for (const grupo of this.cortarEnRachas(franjas)) {
          const espacioId = grupo[0].espacioId;
          sesiones.push({
            componenteId: asignacion.componenteId,
            docenteId: asignacion.docenteId,
            dia,
            franjaIds: grupo.map((franja) => franja.franjaId),
            ...(espacioId ? { espacioId } : {}),
            ordenInicio: grupo[0].orden,
          });
        }
      }
    }

    return sesiones
      .sort(
        (a, b) =>
          DIAS_LECTIVOS.indexOf(a.dia) - DIAS_LECTIVOS.indexOf(b.dia) ||
          a.ordenInicio - b.ordenInicio,
      )
      .map(({ ordenInicio: _ordenInicio, ...sesion }) => sesion);
  }

  private franjasDelDia(
    asignacion: AsignacionCursoEntity,
    dia: DiaSemana,
    jornada: Jornada,
  ): FranjaConOrden[] {
    const franjas: FranjaConOrden[] = [];
    for (const bloque of asignacion.bloques) {
      const orden = jornada.ordenDe(bloque.franjaId);
      if (bloque.dia === dia && orden !== undefined) {
        franjas.push({ franjaId: bloque.franjaId, orden, espacioId: bloque.espacioId });
      }
    }
    return franjas.sort((a, b) => a.orden - b.orden);
  }

  private cortarEnRachas(franjas: readonly FranjaConOrden[]): FranjaConOrden[][] {
    const rachas: FranjaConOrden[][] = [];
    for (const franja of franjas) {
      const ultima = rachas[rachas.length - 1];
      const anterior = ultima?.[ultima.length - 1];
      // Una sesión es una clase en un solo lugar: si cambia el espacio, empieza otra
      if (
        anterior &&
        franja.orden === anterior.orden + 1 &&
        franja.espacioId === anterior.espacioId
      ) {
        ultima.push(franja);
      } else {
        rachas.push([franja]);
      }
    }
    return rachas;
  }
}
