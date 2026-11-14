import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtModuleOptions, JwtSignOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { AutenticacionController } from './api/autenticacion.controller.js';
import { RestablecimientoContrasenaController } from './api/restablecimiento-contrasena.controller.js';
import { AutenticacionService } from './aplicacion/autenticacion.service.js';
import { RestablecimientoContrasenaService } from './aplicacion/restablecimiento-contrasena.service.js';
import { RevocacionTokens } from './aplicacion/revocacion-tokens.js';
import {
  LIMITE_SOLICITUDES_POR_IP,
  MENSAJE_DEMASIADAS_SOLICITUDES,
  VENTANA_LIMITE_POR_IP_MS,
} from './autenticacion.constants.js';
import { RepositorioCuentas } from './dominio/puertos/repositorio-cuentas.js';
import { RepositorioTokensRestablecimiento } from './dominio/puertos/repositorio-tokens-restablecimiento.js';
import { JwtStrategy } from './infraestructura/jwt.strategy.js';
import { RepositorioCuentasPrisma } from './infraestructura/repositorio-cuentas.prisma.js';
import { RepositorioTokensRestablecimientoPrisma } from './infraestructura/repositorio-tokens-restablecimiento.prisma.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';

import { MailModule } from '../../common/mail/mail.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';

/**
 * @description Módulo transversal de autenticación (login con JWT, protección de endpoints y RBAC)
 */
@Module({
  imports: [
    MailModule,
    AuditoriaModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    // Límite por IP de los endpoints públicos de restablecimiento: cada uno fija el suyo con @Throttle.
    ThrottlerModule.forRoot({
      throttlers: [
        { name: 'default', ttl: VENTANA_LIMITE_POR_IP_MS, limit: LIMITE_SOLICITUDES_POR_IP },
      ],
      errorMessage: MENSAJE_DEMASIADAS_SOLICITUDES,
    }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret) {
          throw new Error('JWT_SECRET no está definido en las variables de entorno');
        }
        return {
          secret,
          signOptions: {
            expiresIn: (config.get<string>('JWT_EXPIRES_IN') ??
              '30m') as JwtSignOptions['expiresIn'],
          },
        };
      },
    }),
  ],
  controllers: [AutenticacionController, RestablecimientoContrasenaController],
  providers: [
    AutenticacionService,
    {
      provide: RevocacionTokens,
      inject: [ConfigService],
      useFactory: (config: ConfigService): RevocacionTokens =>
        RevocacionTokens.desdeConfiguracion(config.get<string>('SESION_AVANZADA')),
    },
    RestablecimientoContrasenaService,
    { provide: RepositorioCuentas, useClass: RepositorioCuentasPrisma },
    {
      provide: RepositorioTokensRestablecimiento,
      useClass: RepositorioTokensRestablecimientoPrisma,
    },
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [AutenticacionService, JwtModule, PassportModule, JwtStrategy, JwtAuthGuard, RolesGuard],
})
export class AutenticacionModule {}
