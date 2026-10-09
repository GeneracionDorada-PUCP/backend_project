import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UsuarioAutenticado } from '../../dominio/autenticacion.types.js';

export type { UsuarioAutenticado };

/**
 * @description Decorador de parámetro para extraer el usuario autenticado (request.user),
 * poblado por la estrategia JwtStrategy tras validar el token.
 * Permite obtener todo el objeto de usuario o una propiedad específica opcional.
 */
export const CurrentUser = createParamDecorator(
  (
    propiedad: keyof UsuarioAutenticado | undefined,
    ctx: ExecutionContext,
  ): UsuarioAutenticado | unknown => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as UsuarioAutenticado | undefined;
    if (propiedad && user) {
      return user[propiedad];
    }
    return user;
  },
);
