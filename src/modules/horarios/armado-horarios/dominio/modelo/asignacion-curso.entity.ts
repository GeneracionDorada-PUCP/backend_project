import { BloqueHorarioEntity, claveCelda } from './bloque-horario.entity.js';
import { DiaSemana } from './dia-semana.js';

/**
 * @description Curso de la sección con su docente y los bloques que ocupa en la semana. Mientras
 * el curso tenga clases, todas son con el mismo docente; sin clases, el docente puede elegirse de
 * nuevo.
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

  /**
   * Docente que condiciona al curso: solo lo hay mientras el curso tenga clases. Al liberar la
   * última, el curso queda libre para elegir otro docente. Al guardar, el repositorio borra la
   * asignación sin clases, salvo que ya tenga entregables (entonces la fila se conserva).
   */
  get docenteFijo(): string | null {
    return this.bloquesActuales.length > 0 ? this.docenteActual : null;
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

  /** Cambia el bloque de esa celda por otro de la misma celda (por ejemplo, con otro espacio). */
  reemplazarBloque(nuevo: BloqueHorarioEntity): void {
    const indice = this.bloquesActuales.findIndex((bloque) => bloque.clave === nuevo.clave);
    if (indice !== -1) {
      this.bloquesActuales[indice] = nuevo;
    }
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
