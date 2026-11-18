import { DiaSemana } from './dia-semana.js';

/** Separador usado para formar la clave de una celda (día y franja). */
const SEPARADOR_CLAVE_CELDA = '|';

/**
 * Forma la clave que identifica una celda de la matriz: un día y una franja.
 */
export function claveCelda(dia: DiaSemana, franjaId: string): string {
  return `${dia}${SEPARADOR_CLAVE_CELDA}${franjaId}`;
}

/**
 * @description Una hora pedagógica ocupada por un curso en un día concreto. Una clase de varias
 * horas se guarda como varios bloques, cada uno con su franja. El espacio propio es el aula o sala
 * donde se da esa hora; sin él, la clase usa el aula base de su sección.
 */
export class BloqueHorarioEntity {
  constructor(
    readonly dia: DiaSemana,
    readonly franjaId: string,
    readonly id?: string,
    readonly espacioId: string | null = null,
  ) {}

  get clave(): string {
    return claveCelda(this.dia, this.franjaId);
  }
}
