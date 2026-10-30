import { Module } from '@nestjs/common';
import { ExoneracionesController } from './api/exoneraciones.controller.js';
import { ExoneracionesService } from './aplicacion/exoneraciones.service.js';

@Module({
  controllers: [ExoneracionesController],
  providers: [ExoneracionesService],
  exports: [ExoneracionesService],
})
export class ExoneracionesModule {}
