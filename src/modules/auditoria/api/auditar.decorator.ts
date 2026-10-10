import { SetMetadata } from '@nestjs/common';
import { AUDITAR_KEY } from '../auditoria.constants.js';

/**
 * @description Metadatos que `@Auditar()` asocia a un endpoint.
 */
export interface MetadatosAuditoria {
  accion: string;
  entidad: string;
}

/**
 * Marca un endpoint para que cada llamada quede en la bitácora de auditoría, con su resultado
 * (éxito, rechazado o error), el usuario y la IP. El registro lo hace `AuditoriaInterceptor`.
 *
 * @param accion acción realizada, por ejemplo `CREAR_ESTUDIANTE`
 * @param entidad entidad afectada, por ejemplo `estudiante`
 */
export const Auditar = (accion: string, entidad: string) =>
  SetMetadata<string, MetadatosAuditoria>(AUDITAR_KEY, { accion, entidad });
