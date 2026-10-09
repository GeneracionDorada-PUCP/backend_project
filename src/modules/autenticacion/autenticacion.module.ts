import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AutenticacionController } from './api/autenticacion.controller.js';
import { AutenticacionService } from './aplicacion/autenticacion.service.js';
import { JwtStrategy } from './infraestructura/jwt.strategy.js';
import { JwtAuthGuard } from './infraestructura/jwt-auth.guard.js';

/**
 * @description Módulo transversal de autenticación (login con JWT y protección de endpoints)
 */
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret) {
          throw new Error(
            'JWT_SECRET no está definido en las variables de entorno',
          );
        }
        return {
          secret,
          signOptions: {
            expiresIn: (config.get<string>('JWT_EXPIRES_IN') ?? '8h') as any,
          },
        };
      },
    }),
  ],
  controllers: [AutenticacionController],
  providers: [AutenticacionService, JwtStrategy, JwtAuthGuard],
  exports: [
    AutenticacionService,
    JwtModule,
    PassportModule,
    JwtStrategy,
    JwtAuthGuard,
  ],
})
export class AutenticacionModule {}
