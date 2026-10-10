import { Injectable, Logger } from '@nestjs/common';
import { RepositorioAuditoria } from '../dominio/repositorio-auditoria.js';
import type { DatosRegistroAuditoria } from '../dominio/registro-auditoria.types.js';

/**
 * @description Casos de uso de la bitácora de auditoría (TR-H05). Es la interfaz "Auditoría api"
 * que consumen los demás módulos: solo ofrece registrar eventos.
 */
@Injectable()
export class AuditoriaService {
  private readonly logger = new Logger(AuditoriaService.name);

  constructor(private readonly repositorio: RepositorioAuditoria) {}

  /**
   * Registra un evento en la bitácora. Si el registro falla, el error se deja en los logs del
   * servidor y no se propaga, para que un problema de auditoría no deshaga una operación de
   * negocio que ya se completó.
   *
   * @param datos evento a registrar
   */
  async registrar(datos: DatosRegistroAuditoria): Promise<void> {
    try {
      await this.repositorio.registrar(datos);
    } catch (error: unknown) {
      const motivo = error instanceof Error ? error.message : String(error);
      const traza = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `No se pudo registrar el evento de auditoría "${datos.accion}": ${motivo}`,
        traza,
      );
    }
  }
}
