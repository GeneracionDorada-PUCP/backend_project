import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import type { UsuarioAutenticado } from '../types/usuario-autenticado.js';

/**
 * @description Guard de autorización RBAC (Role-Based Access Control).
 * Verifica si el usuario autenticado posee al menos uno de los roles requeridos
 * anotados con el decorador @Roles().
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Si la ruta o controlador no requiere roles específicos, se permite el acceso
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as UsuarioAutenticado | undefined;

    // Si no hay usuario autenticado en la petición o no posee roles asignados
    if (!user || !user.roles || user.roles.length === 0) {
      throw new ForbiddenException(
        'No tiene permisos para realizar esta acción',
      );
    }

    if (user.debeCambiarPassword) {
      throw new ForbiddenException(
        'Debe cambiar su contraseña temporal antes de continuar',
      );
    }

    // Verifica si el usuario tiene al menos uno de los roles requeridos
    const tieneRol = requiredRoles.some((rol) => user.roles.includes(rol));

    if (!tieneRol) {
      // No exponer los roles requeridos ni los roles del usuario en el mensaje de error por seguridad
      throw new ForbiddenException(
        'No tiene permisos para realizar esta acción',
      );
    }

    return true;
  }
}
