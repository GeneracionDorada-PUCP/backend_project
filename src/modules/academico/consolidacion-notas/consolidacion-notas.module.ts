import { Module } from '@nestjs/common';
import { ConsolidacionNotasController } from './api/consolidacion-notas.controller.js';
import { ConsolidacionNotasService } from './aplicacion/consolidacion-notas.service.js';

@Module({
  controllers: [ConsolidacionNotasController],
  providers: [ConsolidacionNotasService],
  exports: [ConsolidacionNotasService],
})
export class ConsolidacionNotasModule {}
