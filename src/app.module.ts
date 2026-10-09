import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { EstructuraAcademicaModule } from './modules/estructura-academica/estructura-academica.module.js';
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
    PrismaModule,
    EstructuraAcademicaModule,
    EstructuraEscolarModule,
    EvaluacionModule,
    FinanzasModule,
    HorariosModule,
    MatriculaModule,
    OperacionModule,
    UsuariosModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
