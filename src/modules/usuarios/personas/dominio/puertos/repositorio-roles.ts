import type { estado_cuenta } from '@prisma/client';
import type { RolTipo } from '../../../../../common/constants/roles.constants.js';
import type { ContextoRoles, PerfilGestionado } from '../tipos/roles.types.js';

/** Persona con su cuenta de acceso (si la tiene) y la situación que las reglas de roles necesitan. */
export interface EstadoPersonaRoles {
  personaId: string;
  nombre: string;
  cuentaId: string | null;
  correoAcceso: string | null;
  estadoCuenta: estado_cuenta | null;
  contexto: ContextoRoles;
  /** Ids de los cursos que podía enseñar el docente dado de baja; vacío si no hay un perfil dado de baja. */
  cursosAnteriores: string[];
}

/**
 * Cambio de roles que el adaptador escribe en una sola transacción. `perfilesAActivar` se crean si la
 * persona nunca los tuvo o se reactivan si fueron dados de baja; `perfilesADarDeBaja` se dan de baja
 * de forma lógica. `cursosIds` solo se usa si se crea o reactiva el perfil de docente.
 */
export interface CambioDeRoles {
  agregar: readonly RolTipo[];
  quitar: readonly RolTipo[];
  perfilesAActivar: readonly PerfilGestionado[];
  perfilesADarDeBaja: readonly PerfilGestionado[];
  cursosIds: readonly string[];
}

/**
 * @description Puerto de lectura y escritura de los roles de una cuenta. El adaptador arma el contexto
 * de las reglas (perfiles, conteos de otras cuentas activas, si quien actúa es la propia persona) y
 * aplica el cambio de forma atómica.
 */
export abstract class RepositorioRoles {
  /** Estado de la persona y su contexto de roles; null si la persona no existe o está eliminada. */
  abstract contextoDePersona(
    personaId: string,
    actorCuentaId: string,
  ): Promise<EstadoPersonaRoles | null>;

  /**
   * Asigna y retira roles de la cuenta y crea, reactiva o da de baja los perfiles de la persona, todo
   * en una sola operación atómica. Antes de escribir vuelve a comprobar los bloqueos de baja y, al
   * terminar, que quede algún administrador activo; si alguno falla lanza 422 y no queda nada escrito.
   * Un código de docente repetido por una carrera lanza 409.
   */
  abstract aplicarRoles(cuentaId: string, personaId: string, cambio: CambioDeRoles): Promise<void>;

  /**
   * Comprueba que los cursos existan (404) y que su área curricular esté vigente (400), sin escribir nada.
   * El alta de personas la usa antes de crear la persona; `aplicarRoles` la repite dentro de su
   * transacción para cubrir cambios entre ambas llamadas.
   */
  abstract validarCursos(cursosIds: readonly string[]): Promise<void>;
}
