import { Module } from '@nestjs/common';
import { AnioEscolarController } from './api/anio-escolar.controller.js';
import { AnioEscolarService } from './aplicacion/anio-escolar.service.js';

/**
 * @description Módulo de año escolar que agrupa su controlador y servicio
 */
@Module({
  controllers: [AnioEscolarController],
  providers: [AnioEscolarService],
  exports: [AnioEscolarService],
})
export class AnioEscolarModule {}
