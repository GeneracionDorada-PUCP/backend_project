import { Injectable } from '@nestjs/common';
import { Prisma, estado_cuenta } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  RepositorioCuentas,
  type CuentaConRelaciones,
  type CuentaParaRecuperacion,
  type DatosCuentaTemporal,
  type PersonaParaCuenta,
} from '../dominio/puertos/repositorio-cuentas.js';
import { datosContrasenaDefinitiva } from './datos-contrasena.js';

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

  buscarPorCorreoConRelaciones(correoAcceso: string): Promise<CuentaConRelaciones | null> {
    return this.prisma.cuenta_usuario.findUnique({
      where: { correo_acceso: correoAcceso },
      include: INCLUDE_CUENTA,
    });
  }

  registrarAccesoCorrecto(cuentaId: string, ahora: Date): Promise<CuentaConRelaciones> {
    return this.prisma.cuenta_usuario.update({
      where: { id: cuentaId },
      data: { intentos_fallidos: 0, bloqueado_hasta: null, ultimo_acceso: ahora },
      include: INCLUDE_CUENTA,
    });
  }

  async buscarPersona(personaId: string): Promise<PersonaParaCuenta | null> {
    const persona = await this.prisma.persona.findUnique({
      where: { id: personaId },
      select: { id: true, nombres: true, apellido_paterno: true },
    });
    return persona
      ? { id: persona.id, nombres: persona.nombres, apellidoPaterno: persona.apellido_paterno }
      : null;
  }

  async personaTieneCuenta(personaId: string): Promise<boolean> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { persona_id: personaId },
      select: { id: true },
    });
    return cuenta !== null;
  }

  async correoEnUso(correoAcceso: string): Promise<boolean> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { correo_acceso: correoAcceso },
      select: { id: true },
    });
    return cuenta !== null;
  }

  buscarRolPorNombre(nombre: string): Promise<{ id: string } | null> {
    return this.prisma.rol.findFirst({ where: { nombre }, select: { id: true } });
  }

  async personaEsApoderado(personaId: string): Promise<boolean> {
    const apoderado = await this.prisma.apoderado.findFirst({
      where: { persona_id: personaId, fecha_eliminacion: null },
      select: { id: true },
    });
    return apoderado !== null;
  }

  crearCuentaTemporal(datos: DatosCuentaTemporal): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const cuenta = await tx.cuenta_usuario.create({
        data: {
          persona_id: datos.personaId,
          correo_acceso: datos.correoAcceso,
          contrasena_hash: datos.contrasenaHash,
          estado: estado_cuenta.PENDIENTE,
          correo_confirmado: true,
        },
      });
      await tx.cuenta_rol.create({ data: { cuenta_usuario_id: cuenta.id, rol_id: datos.rolId } });
      return { id: cuenta.id };
    });
  }

  async buscarPorCorreo(correoAcceso: string): Promise<CuentaParaRecuperacion | null> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { correo_acceso: correoAcceso },
      select: {
        id: true,
        correo_acceso: true,
        estado: true,
        persona_id: true,
      },
    });
    if (!cuenta) {
      return null;
    }
    return {
      id: cuenta.id,
      correoAcceso: cuenta.correo_acceso,
      estado: cuenta.estado,
      personaId: cuenta.persona_id,
    };
  }

  async guardarContrasena(cuentaId: string, contrasenaHash: string, ahora: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.cuenta_usuario.update({
        where: { id: cuentaId },
        data: datosContrasenaDefinitiva(contrasenaHash, ahora),
      }),
      // Cambiar la contraseña por cualquier camino deja sin efecto los enlaces de restablecimiento pendientes.
      this.prisma.token_restablecimiento.updateMany({
        where: { cuenta_usuario_id: cuentaId, fecha_uso: null, fecha_anulacion: null },
        data: { fecha_anulacion: ahora },
      }),
    ]);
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
