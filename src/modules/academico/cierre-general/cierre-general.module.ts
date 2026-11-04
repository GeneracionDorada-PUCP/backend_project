import { Module } from '@nestjs/common';
import { CompetenciasExigiblesModule } from '../../estructura-escolar/competencias-exigibles/competencias-exigibles.module.js';
import { CierreGeneralController } from './api/cierre-general.controller.js';
import { CierreGeneralService } from './aplicacion/cierre-general.service.js';

@Module({
  imports: [CompetenciasExigiblesModule],
  controllers: [CierreGeneralController],
  providers: [CierreGeneralService],
})
export class CierreGeneralModule {}
