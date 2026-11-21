import { Module } from '@nestjs/common';
import { ConfiguracionEvaluacionModule } from './configuracion-evaluacion/configuracion-evaluacion.module.js';
import { EntregablesModule } from './entregables/entregables.module.js';
import { NivelesLogroModule } from './niveles-logro/niveles-logro.module.js';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';
import { CalificacionesModule } from './calificaciones/calificaciones.module.js';
import { FinalizacionAsignacionPeriodoModule } from './finalizacion-asignacion-periodo/finalizacion-asignacion-periodo.module.js';
import { ExoneracionesModule } from './exoneraciones/exoneraciones.module.js';
import { ConsolidacionNotasModule } from './consolidacion-notas/consolidacion-notas.module.js';
import { LibretaNotasModule } from './libreta-notas/libreta-notas.module.js';
import { CierreGeneralModule } from './cierre-general/cierre-general.module.js';
import { EvaluacionTutoriaModule } from './evaluacion-tutoria/evaluacion-tutoria.module.js';
import { PromocionModule } from './promocion/promocion.module.js';

/**
 * @description Módulo agregador del dominio académico
 */
@Module({
  imports: [
    AutenticacionModule,
    ConfiguracionEvaluacionModule,
    EntregablesModule,
    CalificacionesModule,
    FinalizacionAsignacionPeriodoModule,
    ConsolidacionNotasModule,
    NivelesLogroModule,
    ExoneracionesModule,
    LibretaNotasModule,
    EvaluacionTutoriaModule,
    CierreGeneralModule,
    PromocionModule,
  ],
  exports: [
    ConfiguracionEvaluacionModule,
    EntregablesModule,
    NivelesLogroModule,
    CalificacionesModule,
    FinalizacionAsignacionPeriodoModule,
    ExoneracionesModule,
    ConsolidacionNotasModule,
    EvaluacionTutoriaModule,
    PromocionModule,
  ],
})
export class AcademicoModule {}
