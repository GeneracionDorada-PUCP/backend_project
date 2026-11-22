import type { PersonaEntity } from '../persona.entity.js';
import type { FiltroPersona } from '../persona.types.js';

/**
 * @description Puerto de consulta del directorio de personas: búsqueda y filtrado, y búsqueda por DNI.
 */
export abstract class RepositorioDirectorioPersonas {
  /** Personas no eliminadas que cumplen el filtro, con sus roles de perfil, ordenadas por apellidos y nombres. */
  abstract listar(filtro: FiltroPersona): Promise<PersonaEntity[]>;

  /** La persona no eliminada con ese DNI exacto, o `null`. */
  abstract buscarPorDni(dni: string): Promise<PersonaEntity | null>;
}
