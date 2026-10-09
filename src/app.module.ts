import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { LoggerService } from './common/logger/logger.service.js';
import { HttpExceptionFilter } from './common/filtros/http-exception.filter.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { AcademicoModule } from './modules/academico/academico.module.js';
import { AutenticacionModule } from './modules/autenticacion/autenticacion.module.js';
import { EstructuraEscolarModule } from './modules/estructura-escolar/estructura-escolar.module.js';
import { EvaluacionModule } from './modules/evaluacion/evaluacion.module.js';
import { FinanzasModule } from './modules/finanzas/finanzas.module.js';
import { HorariosModule } from './modules/horarios/horarios.module.js';
import { MatriculaModule } from './modules/matricula/matricula.module.js';
import { OperacionModule } from './modules/operacion/operacion.module.js';
import { UsuariosModule } from './modules/usuarios/usuarios.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AcademicoModule,
    AutenticacionModule,
    EstructuraEscolarModule,
    EvaluacionModule,
    FinanzasModule,
    HorariosModule,
    MatriculaModule,
    OperacionModule,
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
  ],
})
export class AppModule {}
