import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { estado_cuenta } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { RevocacionTokens } from '../aplicacion/revocacion-tokens.js';
import { CODIGO_CUENTA_BLOQUEADA, MENSAJE_CUENTA_BLOQUEADA } from '../autenticacion.constants.js';
import { JwtPayload, UsuarioAutenticado } from '../dominio/autenticacion.types.js';

/** Fila que devuelve la consulta única de la validación: cuenta, persona y roles ya agrupados. */
interface FilaCuenta {
  id: string;
  correo_acceso: string;
  estado: estado_cuenta;
  bloqueado_hasta: Date | null;
  contrasena_cambiada_en: Date | null;
  nombres: string | null;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  roles: string[];
}

/** La fila de la consulta cuando la cuenta tiene una persona asociada. */
type CuentaConPersona = FilaCuenta & { nombres: string; apellido_paterno: string };

/**
 * @description Estrategia de autenticación Passport basada en JWT (Bearer token).
 * Valida la existencia, estado y vigencia de la cuenta del usuario en cada petición protegida.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly revocacion: RevocacionTokens,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error('JWT_SECRET no está definido en las variables de entorno');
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
    this.exigirNoRevocado(payload);
    const cuenta = this.exigirCuentaUtilizable(await this.buscarCuenta(payload.sub));
    this.exigirTokenPosteriorAlCambio(payload, cuenta);
    return aUsuarioAutenticado(cuenta, payload);
  }

  /**
   * Un token emitido antes del último cambio de contraseña de la cuenta no se acepta: cambiar o recuperar
   * la contraseña cierra las demás sesiones. La comparación es en segundos, como el `iat` del token, para
   * que el token que se entrega justo al cambiar la contraseña no quede rechazado. Un token sin `iat` no
   * se compara y vale hasta que venza.
   */
  private exigirTokenPosteriorAlCambio(payload: JwtPayload, cuenta: FilaCuenta): void {
    if (payload.iat === undefined || cuenta.contrasena_cambiada_en === null) {
      return;
    }
    if (payload.iat < Math.floor(cuenta.contrasena_cambiada_en.getTime() / 1000)) {
      throw new UnauthorizedException({
        message: 'La sesión fue cerrada',
        codigo: 'SESION_CERRADA',
      });
    }
  }

  /** Un token cerrado antes de que venza no se acepta. */
  private exigirNoRevocado(payload: JwtPayload): void {
    if (this.revocacion.estaRevocado(payload.jti)) {
      // El código deja que el cliente distinga un token cerrado (por ejemplo, desde otra pestaña) de uno vencido.
      throw new UnauthorizedException({
        message: 'La sesión fue cerrada',
        codigo: 'SESION_CERRADA',
      });
    }
  }

  /**
   * La cuenta del token con su persona y sus roles, o `undefined` si no existe. Es una sola consulta
   * con JOIN: pedir la cuenta con `include` serían cuatro consultas en cada petición autenticada. La
   * consulta no sigue al esquema de Prisma: revisarla si cambian estas tablas.
   */
  private async buscarCuenta(cuentaId: string): Promise<FilaCuenta | undefined> {
    const [cuenta] = await this.prisma.$queryRaw<FilaCuenta[]>`
      SELECT c.id, c.correo_acceso, c.estado::text AS estado, c.bloqueado_hasta,
             c.contrasena_cambiada_en,
             p.nombres, p.apellido_paterno, p.apellido_materno,
             COALESCE(array_agg(r.nombre) FILTER (WHERE r.nombre IS NOT NULL), '{}') AS roles
      FROM cuenta_usuario c
      LEFT JOIN persona p ON p.id = c.persona_id
      LEFT JOIN cuenta_rol cr ON cr.cuenta_usuario_id = c.id
      LEFT JOIN rol r ON r.id = cr.rol_id
      WHERE c.id = ${cuentaId}::uuid
      GROUP BY c.id, p.id`;
    return cuenta;
  }

  /** La cuenta debe existir, estar habilitada, no estar bloqueada y tener una persona asociada. */
  private exigirCuentaUtilizable(cuenta: FilaCuenta | undefined): CuentaConPersona {
    if (!cuenta) {
      throw new UnauthorizedException('Cuenta no encontrada o token inválido');
    }

    if (cuenta.estado === estado_cuenta.BLOQUEADA) {
      throw new UnauthorizedException({
        message: MENSAJE_CUENTA_BLOQUEADA,
        codigo: CODIGO_CUENTA_BLOQUEADA,
      });
    }

    const ahora = new Date();
    if (cuenta.bloqueado_hasta && cuenta.bloqueado_hasta > ahora) {
      throw new UnauthorizedException('La cuenta se encuentra temporalmente bloqueada');
    }

    if (cuenta.nombres === null || cuenta.apellido_paterno === null) {
      throw new UnauthorizedException('La cuenta no tiene una persona asociada');
    }

    return { ...cuenta, nombres: cuenta.nombres, apellido_paterno: cuenta.apellido_paterno };
  }
}

/** Datos que se asignan a `request.user`, con la información de la sesión que trae el token. */
function aUsuarioAutenticado(cuenta: CuentaConPersona, payload: JwtPayload): UsuarioAutenticado {
  return {
    id: cuenta.id,
    correo: cuenta.correo_acceso,
    roles: cuenta.roles,
    nombres: cuenta.nombres,
    apellidoPaterno: cuenta.apellido_paterno,
    apellidoMaterno: cuenta.apellido_materno,
    debeCambiarPassword: cuenta.estado === estado_cuenta.PENDIENTE,
    // Un token anterior a este cambio no trae identificador: sigue siendo válido, pero no se renueva ni se revoca.
    sesion:
      payload.jti && payload.iat && payload.exp
        ? {
            jti: payload.jti,
            emitidoEn: payload.iat,
            expiraEn: payload.exp,
            extensiones: payload.ext ?? 0,
          }
        : undefined,
  };
}
