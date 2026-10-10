import { CustomDecorator, SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * @description Decorador para especificar los roles requeridos para acceder a un endpoint o controlador
 * @param roles Lista de nombres de roles autorizados
 * @example @Roles('Director', 'Administrador')
 */
export const Roles = (...roles: string[]): CustomDecorator<string> =>
  SetMetadata(ROLES_KEY, roles);
