import type { PrismaCuentaUsuarioWithRelations } from '../entities/cuenta-usuario.entity.js';

/** Cuenta de acceso con su persona y sus roles ya cargados. */
export type CuentaConRelaciones = PrismaCuentaUsuarioWithRelations & {
  persona: NonNullable<PrismaCuentaUsuarioWithRelations['persona']>;
  cuenta_rol: NonNullable<PrismaCuentaUsuarioWithRelations['cuenta_rol']>;
};

/**
 * @description Puerto de persistencia de las cuentas de acceso, para las operaciones de contraseña: leer
 * la cuenta, guardar una contraseña nueva y guardar el contador de intentos fallidos.
 */
export abstract class RepositorioCuentas {
  /** Devuelve la cuenta con su persona y sus roles, o `null` si no existe. */
  abstract buscarPorId(cuentaId: string): Promise<CuentaConRelaciones | null>;

  /**
   * Guarda la contraseña definitiva en una sola escritura: deja la cuenta activa, el contador de
   * intentos en cero, sin bloqueo, y anota la hora del cambio, que cierra las sesiones emitidas antes.
   *
   * @param contrasenaHash hash de la contraseña, ya calculado
   * @param ahora hora del cambio, tomada de la aplicación
   */
  abstract guardarContrasena(cuentaId: string, contrasenaHash: string, ahora: Date): Promise<void>;

  /** Guarda el contador de intentos fallidos y el bloqueo temporal; `null` limpia el bloqueo. */
  abstract guardarIntentosFallidos(
    cuentaId: string,
    intentos: number,
    bloqueadoHasta: Date | null,
  ): Promise<void>;
}
