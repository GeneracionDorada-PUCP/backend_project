import type { ParametrosHorario } from './configuracion-horario.types.js';

export abstract class RepositorioConfiguracionHorario {
  abstract obtener(anioEscolarId: string): Promise<Record<string, unknown> | null>;

  abstract guardar(
    anioEscolarId: string,
    parametros: ParametrosHorario,
    hoyLima: string,
  ): Promise<Record<string, unknown>>;
}
