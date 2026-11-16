import { Injectable } from '@nestjs/common';
import { Prisma, estado_cuenta } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { RepositorioTokensRestablecimiento } from '../dominio/puertos/repositorio-tokens-restablecimiento.js';
import { datosContrasenaDefinitiva } from './datos-contrasena.js';

const UN_DIA_MS = 24 * 60 * 60 * 1000;

/** Estados de cuenta que pueden restablecer su contraseña. */
const ESTADOS_HABILITADOS: estado_cuenta[] = [estado_cuenta.ACTIVA, estado_cuenta.PENDIENTE];

/** Enlaces de la cuenta que aún pueden usarse: sin uso y sin anulación. */
const sinUsarNiAnular = (cuentaId: string): Prisma.token_restablecimientoWhereInput => ({
  cuenta_usuario_id: cuentaId,
  fecha_uso: null,
  fecha_anulacion: null,
});

/**
 * @description Implementación del puerto de enlaces de restablecimiento con Prisma.
 */
@Injectable()
export class RepositorioTokensRestablecimientoPrisma extends RepositorioTokensRestablecimiento {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async crear(cuentaId: string, tokenHash: string, expiraEn: Date, ahora: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.token_restablecimiento.updateMany({
        where: sinUsarNiAnular(cuentaId),
        data: { fecha_anulacion: ahora },
      }),
      this.prisma.token_restablecimiento.deleteMany({
        where: {
          cuenta_usuario_id: cuentaId,
          fecha_expiracion: { lt: new Date(ahora.getTime() - UN_DIA_MS) },
        },
      }),
      this.prisma.token_restablecimiento.create({
        data: {
          cuenta_usuario_id: cuentaId,
          token_hash: tokenHash,
          fecha_creacion: ahora,
          fecha_expiracion: expiraEn,
        },
      }),
    ]);
  }

  contarCreadosDesde(cuentaId: string, desde: Date): Promise<number> {
    return this.prisma.token_restablecimiento.count({
      where: { cuenta_usuario_id: cuentaId, fecha_creacion: { gte: desde } },
    });
  }

  async estaVigente(tokenHash: string, ahora: Date): Promise<boolean> {
    const enlace = await this.prisma.token_restablecimiento.findFirst({
      where: {
        token_hash: tokenHash,
        fecha_uso: null,
        fecha_anulacion: null,
        fecha_expiracion: { gt: ahora },
        cuenta_usuario: { estado: { in: ESTADOS_HABILITADOS } },
      },
      select: { id: true },
    });
    return enlace !== null;
  }

  restablecer(tokenHash: string, contrasenaHash: string, ahora: Date): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const enlace = await tx.token_restablecimiento.findUnique({
        where: { token_hash: tokenHash },
        select: { cuenta_usuario_id: true, cuenta_usuario: { select: { estado: true } } },
      });
      if (!enlace || !ESTADOS_HABILITADOS.includes(enlace.cuenta_usuario.estado)) {
        return null;
      }
      if (!(await reclamarEnlace(tx, tokenHash, ahora))) {
        return null;
      }
      await guardarContrasenaYAnularEnlaces(tx, enlace.cuenta_usuario_id, contrasenaHash, ahora);
      return enlace.cuenta_usuario_id;
    });
  }
}

/**
 * Reclama el enlace con un solo UPDATE: si otra persona lo reclamó antes, no afecta ninguna fila.
 *
 * @returns `true` si este intento lo consiguió
 */
async function reclamarEnlace(
  tx: Prisma.TransactionClient,
  tokenHash: string,
  ahora: Date,
): Promise<boolean> {
  const reclamado = await tx.token_restablecimiento.updateMany({
    where: {
      token_hash: tokenHash,
      fecha_uso: null,
      fecha_anulacion: null,
      fecha_expiracion: { gt: ahora },
    },
    data: { fecha_uso: ahora },
  });
  return reclamado.count > 0;
}

/** Deja la contraseña definitiva de la cuenta y anula los demás enlaces que aún estaban pendientes. */
async function guardarContrasenaYAnularEnlaces(
  tx: Prisma.TransactionClient,
  cuentaId: string,
  contrasenaHash: string,
  ahora: Date,
): Promise<void> {
  await tx.cuenta_usuario.update({
    where: { id: cuentaId },
    data: datosContrasenaDefinitiva(contrasenaHash, ahora),
  });
  await tx.token_restablecimiento.updateMany({
    where: sinUsarNiAnular(cuentaId),
    data: { fecha_anulacion: ahora },
  });
}
