import { Module } from '@nestjs/common';
import { CompetenciasExigiblesController } from './api/competencias-exigibles.controller.js';
import { CompetenciasExigiblesService } from './aplicacion/competencias-exigibles.service.js';

@Module({
  controllers: [CompetenciasExigiblesController],
  providers: [CompetenciasExigiblesService],
  exports: [CompetenciasExigiblesService],
})
export class CompetenciasExigiblesModule {}
