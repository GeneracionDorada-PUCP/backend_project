import { Module } from '@nestjs/common';
import { CompetenciasExigiblesModule } from '../../estructura-escolar/competencias-exigibles/competencias-exigibles.module.js';
import { ConsolidacionNotasModule } from '../consolidacion-notas/consolidacion-notas.module.js';
import { EntregablesModule } from '../entregables/entregables.module.js';
import { ConsolidacionAnualModule } from '../consolidacion-anual/consolidacion-anual.module.js';
import { CierreGeneralController } from './api/cierre-general.controller.js';
import { CierreGeneralService } from './aplicacion/cierre-general.service.js';

@Module({
  imports: [
    CompetenciasExigiblesModule,
    ConsolidacionNotasModule,
    EntregablesModule,
    ConsolidacionAnualModule,
  ],
  controllers: [CierreGeneralController],
  providers: [CierreGeneralService],
})
export class CierreGeneralModule {}
