import { Module } from '@nestjs/common';
import { ConfiguracionEvaluacionModule } from './configuracion-evaluacion/configuracion-evaluacion.module.js';
import { EntregablesModule } from './entregables/entregables.module.js';
import { NivelesLogroModule } from './niveles-logro/niveles-logro.module.js';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';
import { CalificacionesModule } from './calificaciones/calificaciones.module.js';
import { LibretaNotasModule } from './libreta-notas/libreta-notas.module.js';

/**
 * @description Módulo agregador del dominio académico
 */
@Module({
  imports: [
    AutenticacionModule,
    ConfiguracionEvaluacionModule,
    EntregablesModule,
    CalificacionesModule,
    NivelesLogroModule,
    LibretaNotasModule,
  ],
  exports: [ConfiguracionEvaluacionModule, EntregablesModule, NivelesLogroModule, CalificacionesModule, LibretaNotasModule],
})
export class AcademicoModule {}
