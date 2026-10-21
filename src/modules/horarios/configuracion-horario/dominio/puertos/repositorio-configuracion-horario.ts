import type { FranjaGenerada, ParametrosHorario } from '../tipos/configuracion-horario.types.js';
import type { AnioConfigurable, JornadaGuardada } from '../tipos/jornada-configurada.types.js';

/**
 * @description Puerto de persistencia de la jornada escolar de un año: sus parámetros, recesos y
 * franjas horarias.
 */
export abstract class RepositorioConfiguracionHorario {
  /** Devuelve la jornada guardada del año, o `null` si aún no se configuró. */
  abstract obtener(anioEscolarId: string): Promise<JornadaGuardada | null>;

  /**
   * Crea o actualiza la jornada del año con sus franjas, en una sola transacción. Las franjas que
   * ya existían conservan su identificador, de modo que los horarios armados las siguen usando.
   *
   * @param verificarEditable Regla que se aplica sobre el año leído dentro de la transacción; debe
   * lanzar un error si la jornada ya no admite cambios.
   * @throws ErrorConfiguracion `ANIO_NO_ENCONTRADO` si el año no existe y `FRANJA_EN_USO` si se
   * quita una hora que algún horario ya usa.
   */
  abstract guardar(
    anioEscolarId: string,
    parametros: ParametrosHorario,
    franjas: readonly FranjaGenerada[],
    verificarEditable: (anio: AnioConfigurable) => void,
  ): Promise<JornadaGuardada>;
}
