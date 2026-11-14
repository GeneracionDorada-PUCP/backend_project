import { Injectable } from '@nestjs/common';
import { Prisma, estado_cuenta } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  RepositorioCuentas,
  type CuentaConRelaciones,
} from '../dominio/puertos/repositorio-cuentas.js';

/** Cuenta con su persona y sus roles, tal como se lee para validar y cambiar contraseñas. */
const INCLUDE_CUENTA = {
  persona: true,
  cuenta_rol: { include: { rol: true } },
} satisfies Prisma.cuenta_usuarioInclude;

/**
 * @description Implementación del puerto de cuentas con Prisma.
 */
@Injectable()
export class RepositorioCuentasPrisma extends RepositorioCuentas {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  buscarPorId(cuentaId: string): Promise<CuentaConRelaciones | null> {
    return this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaId },
      include: INCLUDE_CUENTA,
    });
  }

  async guardarContrasena(cuentaId: string, contrasenaHash: string, ahora: Date): Promise<void> {
    await this.prisma.cuenta_usuario.update({
      where: { id: cuentaId },
      data: {
        contrasena_hash: contrasenaHash,
        estado: estado_cuenta.ACTIVA,
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        contrasena_cambiada_en: ahora,
        fecha_modificacion: ahora,
      },
    });
  }

  async guardarIntentosFallidos(
    cuentaId: string,
    intentos: number,
    bloqueadoHasta: Date | null,
  ): Promise<void> {
    await this.prisma.cuenta_usuario.update({
      where: { id: cuentaId },
      data: { intentos_fallidos: intentos, bloqueado_hasta: bloqueadoHasta },
    });
  }
}
