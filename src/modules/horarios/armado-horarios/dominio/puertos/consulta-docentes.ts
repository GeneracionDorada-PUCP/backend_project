import type { DocenteResumen } from '../tipos/consultas.types.js';

/**
 * @description Puerto de lectura de docentes: quiénes están habilitados para dictar un curso y
 * los nombres a mostrar.
 */
export abstract class ConsultaDocentes {
  abstract habilitadosPara(componenteId: string): Promise<DocenteResumen[]>;

  abstract resumenes(docenteIds: readonly string[]): Promise<DocenteResumen[]>;
}
