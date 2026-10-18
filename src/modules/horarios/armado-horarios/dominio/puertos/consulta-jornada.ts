import { Jornada } from '../modelo/jornada.js';

/**
 * @description Puerto de lectura de la jornada escolar de un año (franjas y recesos). Solo
 * consulta: la jornada se configura en otra pantalla.
 */
export abstract class ConsultaJornada {
  /** Devuelve null si el año aún no tiene jornada configurada. */
  abstract obtenerPorAnio(anioEscolarId: string): Promise<Jornada | null>;
}
