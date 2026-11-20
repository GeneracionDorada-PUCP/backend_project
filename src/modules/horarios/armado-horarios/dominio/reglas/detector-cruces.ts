import type { BloqueHorarioEntity } from '../modelo/bloque-horario.entity.js';
import { DiaSemana } from '../modelo/dia-semana.js';
import type { Cruce, OcupacionDocente, OcupacionEspacio } from '../tipos/horario.types.js';
import { TipoCruce } from '../modelo/tipo-cruce.js';

/**
 * @description Detecta los cruces al armar un horario: una sección no puede tener dos cursos en
 * la misma franja y día, y un docente no puede estar en dos secciones a la vez. Como el aula es
 * la sección, el cruce de aula equivale al cruce de sección.
 */
export class DetectorCruces {
  /**
   * Cruces de una clase nueva: contra los bloques ya ocupados de la sección y contra las franjas
   * que el docente ocupa en otras secciones.
   */
  detectar(
    propuesta: { docenteId: string; dia: DiaSemana; franjaIds: readonly string[] },
    bloquesSeccion: readonly BloqueHorarioEntity[],
    ocupacionDocente: readonly OcupacionDocente[],
  ): Cruce[] {
    return [
      ...this.detectarDeSeccion(propuesta.dia, propuesta.franjaIds, bloquesSeccion),
      ...this.detectarDeDocenteEnFranjas(
        propuesta.docenteId,
        propuesta.dia,
        propuesta.franjaIds,
        ocupacionDocente,
      ),
    ];
  }

  /**
   * Franjas de un día que la sección ya tiene ocupadas.
   */
  detectarDeSeccion(
    dia: DiaSemana,
    franjaIds: readonly string[],
    bloquesSeccion: readonly BloqueHorarioEntity[],
  ): Cruce[] {
    return franjaIds
      .filter((franjaId) =>
        bloquesSeccion.some((bloque) => bloque.dia === dia && bloque.franjaId === franjaId),
      )
      .map((franjaId) => ({ tipo: TipoCruce.SECCION, dia, franjaId }));
  }

  /**
   * Franjas de un día en las que el docente ya está ocupado en otra sección.
   */
  detectarDeDocenteEnFranjas(
    docenteId: string,
    dia: DiaSemana,
    franjaIds: readonly string[],
    ocupacionDocente: readonly OcupacionDocente[],
  ): Cruce[] {
    const cruces: Cruce[] = [];
    for (const franjaId of franjaIds) {
      const otraSeccion = ocupacionDocente.find(
        (ocupacion) =>
          ocupacion.docenteId === docenteId &&
          ocupacion.dia === dia &&
          ocupacion.franjaId === franjaId,
      );
      if (otraSeccion) {
        cruces.push({ tipo: TipoCruce.DOCENTE, dia, franjaId, seccionId: otraSeccion.seccionId });
      }
    }
    return cruces;
  }

  /**
   * Franjas de un día en las que el espacio ya está ocupado por otra sección. Sin espacio no hay
   * nada que revisar.
   */
  detectarDeEspacio(
    espacioId: string | null,
    dia: DiaSemana,
    franjaIds: readonly string[],
    ocupacionEspacio: readonly OcupacionEspacio[],
  ): Cruce[] {
    if (espacioId === null) {
      return [];
    }
    const cruces: Cruce[] = [];
    for (const franjaId of franjaIds) {
      const ocupada = ocupacionEspacio.find(
        (ocupacion) =>
          ocupacion.espacioId === espacioId &&
          ocupacion.dia === dia &&
          ocupacion.franjaId === franjaId,
      );
      if (ocupada) {
        cruces.push({
          tipo: TipoCruce.ESPACIO,
          dia,
          franjaId,
          seccionId: ocupada.seccionId,
          espacioId,
        });
      }
    }
    return cruces;
  }

  /**
   * Cruces de un docente con un conjunto de bloques, por ejemplo al cambiar el docente de un
   * curso o al volver a validar un horario antes de aprobarlo.
   */
  detectarDeDocente(
    docenteId: string,
    bloques: readonly BloqueHorarioEntity[],
    ocupacionDocente: readonly OcupacionDocente[],
  ): Cruce[] {
    return bloques.flatMap((bloque) =>
      this.detectarDeDocenteEnFranjas(docenteId, bloque.dia, [bloque.franjaId], ocupacionDocente),
    );
  }
}
