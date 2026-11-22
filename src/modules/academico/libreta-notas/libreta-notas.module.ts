import { Module } from '@nestjs/common';
import { CompetenciasExigiblesModule } from '../../estructura-escolar/competencias-exigibles/competencias-exigibles.module.js';
import { ConsolidacionNotasModule } from '../consolidacion-notas/consolidacion-notas.module.js';
import { ExoneracionesModule } from '../exoneraciones/exoneraciones.module.js';
import { CompartidoModule } from '../../asistencia/compartido/compartido.module.js';
import { LibretaNotasController } from './api/libreta-notas.controller.js';
import { LibretaNotasService } from './aplicacion/libreta-notas.service.js';

@Module({
  imports: [CompetenciasExigiblesModule, ConsolidacionNotasModule, ExoneracionesModule, CompartidoModule],
  controllers: [LibretaNotasController],
  providers: [LibretaNotasService],
})
export class LibretaNotasModule {}
