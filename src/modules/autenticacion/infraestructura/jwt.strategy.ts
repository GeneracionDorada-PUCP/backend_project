import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { estado_cuenta } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  JwtPayload,
  UsuarioAutenticado,
} from '../dominio/autenticacion.types.js';

/**
 * @description Estrategia de autenticación Passport basada en JWT (Bearer token).
 * Valida la existencia, estado y vigencia de la cuenta del usuario en cada petición protegida.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error(
        'JWT_SECRET no está definido en las variables de entorno',
      );
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  /**
   * Valida el payload extraído del JWT.
   * Busca la cuenta en BD, verifica que esté ACTIVA y no bloqueada.
   * Retorna los datos que se asignarán a request.user.
   */
  async validate(payload: JwtPayload): Promise<UsuarioAutenticado> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: payload.sub },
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
      throw new UnauthorizedException('Cuenta no encontrada o token inválido');
    }

    if (
      cuenta.estado !== estado_cuenta.ACTIVA &&
      cuenta.estado !== estado_cuenta.PENDIENTE
    ) {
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
      correo: cuenta.correo_acceso,
      roles,
      nombres: cuenta.persona.nombres,
      apellidoPaterno: cuenta.persona.apellido_paterno,
      apellidoMaterno: cuenta.persona.apellido_materno,
      debeCambiarPassword: cuenta.estado === estado_cuenta.PENDIENTE,
    };
  }
}
