import { Module } from '@nestjs/common';
import { ConsolidacionNotasController } from './api/consolidacion-notas.controller.js';
import { ConsolidacionNotasService } from './aplicacion/consolidacion-notas.service.js';
import { CompetenciasExigiblesModule } from '../../estructura-escolar/competencias-exigibles/competencias-exigibles.module.js';
import { ExoneracionesModule } from '../exoneraciones/exoneraciones.module.js';

@Module({
  imports: [CompetenciasExigiblesModule, ExoneracionesModule],
  controllers: [ConsolidacionNotasController],
  providers: [ConsolidacionNotasService],
  exports: [ConsolidacionNotasService],
})
export class ConsolidacionNotasModule {}
