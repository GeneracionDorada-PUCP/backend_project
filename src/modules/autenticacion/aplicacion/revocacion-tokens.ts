/**
 * @description Lista, en memoria, de los tokens cuya sesión se cerró antes de que vencieran. Cada token se
 * identifica por su `jti` y se recuerda solo hasta su vencimiento, porque después ya no sirve igual.
 *
 * shortcut: vive en memoria, así que un reinicio del servidor la vacía (un token cerrado volvería a servir
 * hasta su vencimiento, 30 minutos como máximo) y no se comparte entre varias instancias; pasar a una
 * tabla cuando el backend corra en más de una instancia.
 *
 * Es el único punto que activa o apaga el cierre real de las sesiones: con `SESION_AVANZADA` distinta de
 * `true` no registra revocaciones y ningún token figura como cerrado, así que cerrar sesión solo limpia
 * el navegador y varias cuentas pueden convivir en pestañas distintas. Se activa en la última iteración.
 */
export class RevocacionTokens {
  /** `jti` → vencimiento del token (segundos desde 1970) y desde cuándo está revocado (milisegundos). */
  private readonly revocados = new Map<string, { expiraEn: number; desdeMs: number }>();

  constructor(private readonly activa: boolean = true) {}

  /** Crea la lista según la variable de entorno `SESION_AVANZADA`: solo el valor `true` la activa. */
  static desdeConfiguracion(sesionAvanzada: string | undefined): RevocacionTokens {
    return new RevocacionTokens(sesionAvanzada === 'true');
  }

  /**
   * Revoca un token. Con `desdeMs` en el futuro, el token sigue valiendo hasta esa fecha: sirve para dar
   * un margen a las peticiones que ya iban en camino cuando el cliente cambia a un token nuevo.
   *
   * @param expiraEn vencimiento del token, en segundos desde 1970
   * @param desdeMs desde cuándo vale la revocación, en milisegundos desde 1970 (por defecto, ahora)
   */
  revocar(jti: string, expiraEn: number, desdeMs: number = Date.now()): void {
    if (!this.activa) {
      return;
    }
    this.olvidarVencidos();
    // Una revocación nunca se retrasa: volver a pedirla solo puede adelantarla (por ejemplo, al cerrar sesión).
    const anterior = this.revocados.get(jti);
    this.revocados.set(jti, { expiraEn, desdeMs: Math.min(desdeMs, anterior?.desdeMs ?? desdeMs) });
  }

  /** Indica si el token ya tiene una revocación, vigente o programada para unos segundos después. */
  tieneRevocacion(jti: string | undefined): boolean {
    return jti !== undefined && this.revocados.has(jti);
  }

  estaRevocado(jti: string | undefined): boolean {
    const revocacion = jti === undefined ? undefined : this.revocados.get(jti);
    return revocacion !== undefined && Date.now() >= revocacion.desdeMs;
  }

  private olvidarVencidos(): void {
    const ahora = Math.floor(Date.now() / 1000);
    for (const [jti, { expiraEn }] of this.revocados) {
      if (expiraEn <= ahora) {
        this.revocados.delete(jti);
      }
    }
  }
}
