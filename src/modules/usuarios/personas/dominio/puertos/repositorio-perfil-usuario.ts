import type { PerfilUsuarioEntity } from '../perfil-usuario.entity.js';
import type { DatosActualizacionPerfil } from '../persona.types.js';

/**
 * @description Puerto del perfil propio de la persona con sesión: lectura (TR-H14) y cambio de sus datos de contacto
 * (TR-H17).
 */
export abstract class RepositorioPerfilUsuario {
  /** El perfil de la cuenta; `null` si la cuenta no existe o su persona está eliminada. */
  abstract perfilDeCuenta(cuentaId: string): Promise<PerfilUsuarioEntity | null>;

  /**
   * Cambia solo los datos de contacto enviados de la persona de la cuenta.
   * @returns `false` si la cuenta no existe o su persona está eliminada (no se escribió nada)
   */
  abstract actualizarContacto(cuentaId: string, datos: DatosActualizacionPerfil): Promise<boolean>;
}
