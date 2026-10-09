import { Module } from '@nestjs/common';
import { GradoController } from './api/grado.controller.js';
import { GradoService } from './aplicacion/grado.service.js';
import { LoggerService } from '../../../common/logger/logger.service.js';

/**
 * @description Módulo de grado escolar que agrupa su controlador y servicio
 */
@Module({
  controllers: [GradoController],
  providers: [GradoService, LoggerService],
  exports: [GradoService],
})
export class GradoModule {}
