import { CustomDecorator, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * @description Decorador para marcar endpoints como públicos, omitiendo la verificación
 * del AuthGuard global cuando este se active (Parte C).
 */
export const Public = (): CustomDecorator<string> =>
  SetMetadata(IS_PUBLIC_KEY, true);
