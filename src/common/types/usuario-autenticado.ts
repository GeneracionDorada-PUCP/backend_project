/**
 * @description Datos públicos del usuario autenticado (sin campos sensibles).
 * Es el usuario que `JwtStrategy` deja en `request.user` tras validar el token, y lo leen los
 * guards y decoradores transversales de `common/`, por eso vive aquí y no en un módulo.
 */
export interface UsuarioAutenticado {
  id: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  correo: string;
  roles: string[];
  debeCambiarPassword?: boolean;
}
