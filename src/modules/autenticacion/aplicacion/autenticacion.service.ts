import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { PrismaCuentaUsuarioWithRelations } from '../dominio/entities/cuenta-usuario.entity.js';
import {
  JwtPayload,
  LoginResponse,
  MAX_INTENTOS_FALLIDOS,
  MINUTOS_BLOQUEO,
  UsuarioAutenticado,
} from '../dominio/autenticacion.types.js';

/** Mensaje genérico: no revela si falló el correo o la contraseña */
const MENSAJE_CREDENCIALES = 'Credenciales incorrectas';

type CuentaConRelaciones = PrismaCuentaUsuarioWithRelations & {
  persona: NonNullable<PrismaCuentaUsuarioWithRelations['persona']>;
  cuenta_rol: NonNullable<PrismaCuentaUsuarioWithRelations['cuenta_rol']>;
};

@Injectable()
export class AutenticacionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Valida las credenciales de una cuenta.
   * Retorna la cuenta con persona y roles, o null si las credenciales no son válidas.
   */
  async validarUsuario(
    correoAcceso: string,
    contrasena: string,
  ): Promise<CuentaConRelaciones | null> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { correo_acceso: correoAcceso.trim() },
      include: {
        persona: true,
        cuenta_rol: { include: { rol: true } },
      },
    });

    if (!cuenta) {
      return null;
    }

    if (cuenta.estado !== estado_cuenta.ACTIVA) {
      throw new UnauthorizedException(
        'La cuenta no se encuentra habilitada para iniciar sesión',
      );
    }

    const ahora = new Date();
    if (cuenta.bloqueado_hasta && cuenta.bloqueado_hasta > ahora) {
      const minutosRestantes = Math.ceil(
        (cuenta.bloqueado_hasta.getTime() - ahora.getTime()) / 60000,
      );
      throw new UnauthorizedException(
        `Cuenta bloqueada temporalmente por intentos fallidos. Intente nuevamente en ${minutosRestantes} minuto(s)`,
      );
    }

    const contrasenaValida = await bcrypt.compare(
      contrasena,
      cuenta.contrasena_hash,
    );

    if (!contrasenaValida) {
      const intentos = cuenta.intentos_fallidos + 1;
      const bloquear = intentos >= MAX_INTENTOS_FALLIDOS;

      await this.prisma.cuenta_usuario.update({
        where: { id: cuenta.id },
        data: {
          intentos_fallidos: intentos,
          bloqueado_hasta: bloquear
            ? new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60000)
            : cuenta.bloqueado_hasta,
        },
      });

      return null;
    }

    const actualizada = await this.prisma.cuenta_usuario.update({
      where: { id: cuenta.id },
      data: {
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        ultimo_acceso: ahora,
      },
      include: {
        persona: true,
        cuenta_rol: { include: { rol: true } },
      },
    });

    return actualizada;
  }

  /**
   * Inicia sesión y emite un token JWT
   */
  async login(correoAcceso: string, contrasena: string): Promise<LoginResponse> {
    const cuenta = await this.validarUsuario(correoAcceso, contrasena);

    if (!cuenta) {
      throw new UnauthorizedException(MENSAJE_CREDENCIALES);
    }

    const roles = cuenta.cuenta_rol
      .map((cr) => cr.rol?.nombre)
      .filter((nombre): nombre is string => Boolean(nombre));

    const payload: JwtPayload = {
      sub: cuenta.id,
      correo: cuenta.correo_acceso,
      roles,
    };

    return {
      access_token: this.jwtService.sign(payload),
      usuario: {
        id: cuenta.id,
        nombres: cuenta.persona.nombres,
        apellidoPaterno: cuenta.persona.apellido_paterno,
        apellidoMaterno: cuenta.persona.apellido_materno,
        correo: cuenta.correo_acceso,
        roles,
      },
    };
  }

  /**
   * Obtiene los datos del usuario autenticado por su ID de cuenta
   */
  async me(usuarioId: string): Promise<UsuarioAutenticado> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: usuarioId },
      include: {
        persona: true,
        cuenta_rol: {
          include: {
            rol: true,
          },
        },
      },
    });

    if (!cuenta) {
      throw new UnauthorizedException('Cuenta no encontrada');
    }

    if (cuenta.estado !== estado_cuenta.ACTIVA) {
      throw new UnauthorizedException(
        'La cuenta no se encuentra habilitada para acceder',
      );
    }

    const ahora = new Date();
    if (cuenta.bloqueado_hasta && cuenta.bloqueado_hasta > ahora) {
      throw new UnauthorizedException(
        'La cuenta se encuentra temporalmente bloqueada',
      );
    }

    if (!cuenta.persona) {
      throw new UnauthorizedException(
        'La cuenta no tiene una persona asociada',
      );
    }

    const roles = cuenta.cuenta_rol
      .map((cr) => cr.rol?.nombre)
      .filter((nombre): nombre is string => Boolean(nombre));

    return {
      id: cuenta.id,
      nombres: cuenta.persona.nombres,
      apellidoPaterno: cuenta.persona.apellido_paterno,
      apellidoMaterno: cuenta.persona.apellido_materno,
      correo: cuenta.correo_acceso,
      roles,
    };
  }
}
