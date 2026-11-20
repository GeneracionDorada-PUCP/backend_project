import type { OcupacionEspacio } from '../tipos/horario.types.js';

/**
 * @description Puerto de lectura de las franjas en que los espacios ya están ocupados en los horarios
 * de las demás secciones de un año, sean borradores o aprobados. La ocupación es la efectiva: el
 * espacio propio de la clase o, si no lo tiene, el aula base de su sección.
 */
export abstract class ConsultaOcupacionEspacio {
  abstract delAnio(anioEscolarId: string, excluirSeccionId: string): Promise<OcupacionEspacio[]>;
}
