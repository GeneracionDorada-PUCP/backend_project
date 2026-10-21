import type { Franja, Receso } from '../tipos/horario.types.js';

/**
 * @description Jornada escolar de un año: las franjas (horas pedagógicas) en orden y los recesos.
 * Para saber si varias franjas son consecutivas solo se mira su orden; los recesos no las separan.
 */
export class Jornada {
  private readonly franjasOrdenadas: readonly Franja[];

  constructor(
    franjas: readonly Franja[],
    readonly recesos: readonly Receso[] = [],
  ) {
    this.franjasOrdenadas = [...franjas].sort((a, b) => a.orden - b.orden);
  }

  get franjas(): readonly Franja[] {
    return this.franjasOrdenadas;
  }

  buscarFranja(franjaId: string): Franja | undefined {
    return this.franjasOrdenadas.find((franja) => franja.id === franjaId);
  }

  contiene(franjaId: string): boolean {
    return this.buscarFranja(franjaId) !== undefined;
  }

  ordenDe(franjaId: string): number | undefined {
    return this.buscarFranja(franjaId)?.orden;
  }

  /**
   * Indica si las franjas forman una secuencia sin saltos ni repetidos, en cualquier orden de
   * entrada. Devuelve false si la lista está vacía o alguna franja no pertenece a la jornada.
   */
  sonConsecutivas(franjaIds: readonly string[]): boolean {
    if (franjaIds.length === 0) {
      return false;
    }

    const ordenes: number[] = [];
    for (const franjaId of franjaIds) {
      const orden = this.ordenDe(franjaId);
      if (orden === undefined) {
        return false;
      }
      ordenes.push(orden);
    }

    ordenes.sort((a, b) => a - b);
    return ordenes.every((orden, indice) => indice === 0 || orden === ordenes[indice - 1] + 1);
  }

  recesoDespuesDe(orden: number): Receso | undefined {
    return this.recesos.find((receso) => receso.despuesDeHora === orden);
  }
}
