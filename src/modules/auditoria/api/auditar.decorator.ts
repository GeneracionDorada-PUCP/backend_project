import { CustomDecorator, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import { AUDITAR_KEY } from '../auditoria.constants.js';

/**
 * @description Metadatos que `@Auditar()` asocia a un endpoint.
 */
export interface MetadatosAuditoria {
  accion: string;
  entidad: string;
  /**
   * Indica de dónde sacar el id de la entidad cuando no está en la ruta ni en la respuesta de la forma
   * habitual. Si devuelve algo que no es un UUID, se usan los demás orígenes.
   */
  entidadId?: (solicitud: Request, respuesta: unknown) => unknown;
}

/**
 * Marca un endpoint para que cada llamada quede en la bitácora de auditoría, con su resultado
 * (éxito, rechazado o error), el usuario y la IP. El registro lo hace `AuditoriaInterceptor`.
 *
 * El id de la entidad se toma, por orden, de `opciones.entidadId`, del parámetro `:id` de la ruta, del `id`
 * de la respuesta y de cualquier otro parámetro de la ruta que sea un UUID.
 *
 * @param accion acción realizada, por ejemplo `CREAR_ESTUDIANTE`
 * @param entidad entidad afectada, por ejemplo `estudiante`
 * @param opciones `entidadId`: de dónde sacar el id cuando la ruta no lo trae, por ejemplo de un campo
 * de la respuesta
 */
export const Auditar = (
  accion: string,
  entidad: string,
  opciones: Pick<MetadatosAuditoria, 'entidadId'> = {},
): CustomDecorator<string> =>
  SetMetadata<string, MetadatosAuditoria>(AUDITAR_KEY, { accion, entidad, ...opciones });
