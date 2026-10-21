import type { OcupacionDocente } from '../tipos/horario.types.js';

/**
 * @description Puerto de lectura de las franjas que los docentes ya ocupan en los horarios de las
 * demás secciones de un año, sean borradores o aprobados.
 */
export abstract class ConsultaOcupacionDocente {
  abstract deDocentes(
    docenteIds: readonly string[],
    anioEscolarId: string,
    excluirSeccionId: string,
  ): Promise<OcupacionDocente[]>;
}
