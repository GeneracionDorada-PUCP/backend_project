import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { validarEntorno } from './common/config/validar-entorno.js';
import { LoggerService } from './common/logger/logger.service.js';
import { HttpExceptionFilter } from './common/filtros/http-exception.filter.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { MailModule } from './common/mail/mail.module.js';
import { AcademicoModule } from './modules/academico/academico.module.js';
import { AsistenciaModule } from './modules/asistencia/asistencia.module.js';
import { AuditoriaModule } from './modules/auditoria/auditoria.module.js';
import { AutenticacionModule } from './modules/autenticacion/autenticacion.module.js';
import { EstructuraEscolarModule } from './modules/estructura-escolar/estructura-escolar.module.js';
import { FinancieroModule } from './modules/financiero/financiero.module.js';
import { HorariosModule } from './modules/horarios/horarios.module.js';
import { MatriculaModule } from './modules/matricula/matricula.module.js';
import { UsuariosModule } from './modules/usuarios/usuarios.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validarEntorno }),
    PrismaModule,
    MailModule,
    AcademicoModule,
    AsistenciaModule,
    AuditoriaModule,
    AutenticacionModule,
    EstructuraEscolarModule,
    FinancieroModule,
    HorariosModule,
    MatriculaModule,
    UsuariosModule,
  ],
  controllers: [],
  providers: [
    LoggerService,
    {
      provide: APP_FILTER,
      useFactory: (logger: LoggerService) => new HttpExceptionFilter(logger),
      inject: [LoggerService],
    },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
