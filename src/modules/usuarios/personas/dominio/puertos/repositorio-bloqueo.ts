import type { estado_cuenta } from '@prisma/client';
import type { AccionBloqueo, MotivoBloqueo, SituacionCuenta } from '../tipos/bloqueo.types.js';
import type { CodigoAdvertencia } from '../tipos/roles.types.js';

/** Resultado de aplicar una acción: quedó hecha (con el estado final y los avisos) o se rechazó con su motivo. */
export type ResultadoAplicacionBloqueo =
  | { aplicado: true; estado: estado_cuenta; advertencias: CodigoAdvertencia[] }
  | { aplicado: false; motivo: MotivoBloqueo };

/**
 * @description Puerto de lectura y escritura del bloqueo de cuentas. El adaptador arma la situación de la
 * persona (con los conteos de otras cuentas activas) y aplica el cambio de estado de forma atómica.
 */
export abstract class RepositorioBloqueo {
  /** Situación de la persona frente al bloqueo; null si la persona no existe o está eliminada. */
  abstract situacionDe(personaId: string, actorCuentaId: string): Promise<SituacionCuenta | null>;

  /**
   * Bloquea o desbloquea la cuenta de la persona. Con el candado de roles tomado vuelve a leer la
   * situación y a evaluar la regla, de modo que dos cambios simultáneos no dejen al sistema sin
   * administrador activo; si la regla rechaza, no escribe nada. Desbloquear deja la cuenta sin intentos
   * fallidos ni bloqueo temporal. Devuelve null si la persona no existe o está eliminada.
   */
  abstract aplicar(
    personaId: string,
    actorCuentaId: string,
    accion: AccionBloqueo,
  ): Promise<ResultadoAplicacionBloqueo | null>;
}
