import { Module } from '@nestjs/common';
import { AniosEscolaresController } from './api/anios-escolares.controller.js';
import { AniosEscolaresService } from './aplicacion/anios-escolares.service.js';

/**
 * @description Módulo de año escolar que agrupa su controlador y servicio
 */
@Module({
  controllers: [AniosEscolaresController],
  providers: [AniosEscolaresService],
  exports: [AniosEscolaresService],
})
export class AniosEscolaresModule {}
