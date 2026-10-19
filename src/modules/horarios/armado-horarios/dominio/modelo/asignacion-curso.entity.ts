import { BloqueHorarioEntity, claveCelda } from './bloque-horario.entity.js';
import { DiaSemana } from './dia-semana.js';

/**
 * @description Curso de la sección con su docente y los bloques que ocupa en la semana. Hay un
 * solo docente por curso en cada horario.
 */
export class AsignacionCursoEntity {
  private docenteActual: string;
  private readonly bloquesActuales: BloqueHorarioEntity[];

  constructor(
    readonly componenteId: string,
    docenteId: string,
    bloques: readonly BloqueHorarioEntity[] = [],
    readonly id?: string,
  ) {
    this.docenteActual = docenteId;
    this.bloquesActuales = [...bloques];
  }

  get docenteId(): string {
    return this.docenteActual;
  }

  get bloques(): readonly BloqueHorarioEntity[] {
    return this.bloquesActuales;
  }

  get cantidadBloques(): number {
    return this.bloquesActuales.length;
  }

  ocupa(dia: DiaSemana, franjaId: string): boolean {
    const clave = claveCelda(dia, franjaId);
    return this.bloquesActuales.some((bloque) => bloque.clave === clave);
  }

  agregarBloques(nuevos: readonly BloqueHorarioEntity[]): void {
    this.bloquesActuales.push(...nuevos);
  }

  /**
   * Quita el bloque de la celda indicada. Devuelve true si existía.
   */
  retirarBloque(dia: DiaSemana, franjaId: string): boolean {
    const clave = claveCelda(dia, franjaId);
    const indice = this.bloquesActuales.findIndex((bloque) => bloque.clave === clave);
    if (indice === -1) {
      return false;
    }
    this.bloquesActuales.splice(indice, 1);
    return true;
  }

  reasignarDocente(nuevoDocenteId: string): void {
    this.docenteActual = nuevoDocenteId;
  }
}
