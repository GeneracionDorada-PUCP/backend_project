/**
 * @description Datos públicos del usuario autenticado (sin campos sensibles).
 * Es el usuario que `JwtStrategy` deja en `request.user` tras validar el token, y lo leen los
 * guards y decoradores transversales de `common/`, por eso vive aquí y no en un módulo.
 */
/** Identificador y fechas del token de la sesión, en segundos desde 1970. */
export interface SesionToken {
  jti: string;
  emitidoEn: number;
  expiraEn: number;
  /** Cuántas veces se extendió la sesión con este token (0 en un inicio de sesión recién hecho). */
  extensiones: number;
}

export interface UsuarioAutenticado {
  id: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  correo: string;
  roles: string[];
  debeCambiarPassword?: boolean;
  /** Token con el que se autenticó la petición; lo deja `JwtStrategy` y no forma parte de las respuestas. */
  sesion?: SesionToken;
}
