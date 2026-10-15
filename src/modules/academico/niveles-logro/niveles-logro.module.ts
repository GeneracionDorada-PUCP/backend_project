import { Module } from '@nestjs/common';
import { NivelesLogroController } from './api/niveles-logro.controller.js';
import { NivelesLogroService } from './aplicacion/niveles-logro.service.js';

/**
 * @description Módulo de solo lectura del catálogo de niveles de logro del MINEDU
 */
@Module({
  controllers: [NivelesLogroController],
  providers: [NivelesLogroService],
  exports: [NivelesLogroService],
})
export class NivelesLogroModule {}
