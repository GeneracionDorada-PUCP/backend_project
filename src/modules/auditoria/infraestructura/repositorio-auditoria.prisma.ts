import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { RepositorioAuditoria } from '../dominio/repositorio-auditoria.js';
import type { DatosRegistroAuditoria } from '../dominio/registro-auditoria.types.js';

/**
 * @description Implementación del puerto `RepositorioAuditoria` sobre la tabla `log_auditoria`
 * mediante Prisma. Solo inserta registros.
 */
@Injectable()
export class RepositorioAuditoriaPrisma implements RepositorioAuditoria {
  constructor(private readonly prisma: PrismaService) {}

  async registrar(datos: DatosRegistroAuditoria): Promise<void> {
    await this.prisma.log_auditoria.create({
      data: {
        cuenta_usuario_id: datos.cuentaUsuarioId,
        ip: datos.ip,
        accion: datos.accion,
        entidad_afectada: datos.entidadAfectada,
        entidad_id: datos.entidadId,
        datos_antes: datos.datosAntes ? (datos.datosAntes as Prisma.InputJsonObject) : undefined,
        datos_despues: datos.datosDespues
          ? (datos.datosDespues as Prisma.InputJsonObject)
          : undefined,
        resultado: datos.resultado,
      },
    });
  }
}
