import type { DatosRegistroAuditoria } from './registro-auditoria.types.js';

/**
 * @description Puerto de persistencia de la bitácora de auditoría. Solo permite registrar:
 * no existen operaciones para modificar ni borrar eventos, de modo que ningún proceso de negocio
 * pueda alterar la bitácora (TR-H05). Es una clase abstracta para poder usarla como token de
 * inyección de NestJS; la implementación vive en `infraestructura/`.
 */
export abstract class RepositorioAuditoria {
  abstract registrar(datos: DatosRegistroAuditoria): Promise<void>;
}
