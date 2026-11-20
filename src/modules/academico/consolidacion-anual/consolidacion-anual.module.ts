import { Module } from '@nestjs/common';
import { ConsolidacionAnualService } from './aplicacion/consolidacion-anual.service.js';
import { ConsolidacionAnualController } from './api/consolidacion-anual.controller.js';

@Module({
  controllers: [ConsolidacionAnualController],
  providers: [ConsolidacionAnualService],
  exports: [ConsolidacionAnualService],
})
export class ConsolidacionAnualModule {}
