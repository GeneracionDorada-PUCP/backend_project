/**
 * @description Puerto de persistencia de los enlaces de restablecimiento de contraseña. Solo trabaja con el
 * hash del token: el token en claro no llega nunca a este puerto.
 */
export abstract class RepositorioTokensRestablecimiento {
  /**
   * Guarda un enlace nuevo. En una sola transacción anula los enlaces vigentes de la cuenta, borra los
   * vencidos hace más de un día y guarda el nuevo, así que una cuenta tiene un solo enlace vigente.
   *
   * @param tokenHash hash del token que viaja en el enlace
   * @param expiraEn instante en que vence el enlace
   * @param ahora instante de la solicitud, tomado de la aplicación
   */
  abstract crear(cuentaId: string, tokenHash: string, expiraEn: Date, ahora: Date): Promise<void>;

  /** Cuenta los enlaces de la cuenta creados desde `desde` (sirve al tope de enlaces por cuenta). */
  abstract contarCreadosDesde(cuentaId: string, desde: Date): Promise<number>;

  /**
   * Indica si el enlace sirve, sin consumirlo: no está usado ni anulado, no venció y su cuenta está activa o
   * pendiente.
   */
  abstract estaVigente(tokenHash: string, ahora: Date): Promise<boolean>;

  /**
   * Consume el enlace y deja la contraseña definitiva de la cuenta, todo en una transacción. Si dos personas
   * abren el enlace a la vez, solo una lo consigue. Una cuenta que no esté activa ni pendiente no se
   * restablece ni se reactiva, y el enlace no se consume. Al terminar anula los demás enlaces pendientes.
   *
   * @param contrasenaHash hash de la contraseña nueva, ya calculado
   * @returns el id de la cuenta restablecida, o `null` si el enlace no sirve
   */
  abstract restablecer(
    tokenHash: string,
    contrasenaHash: string,
    ahora: Date,
  ): Promise<string | null>;
}
