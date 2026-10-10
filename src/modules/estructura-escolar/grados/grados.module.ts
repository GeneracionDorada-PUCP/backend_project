import { Module } from '@nestjs/common';
import { GradosController } from './api/grados.controller.js';
import { GradosService } from './aplicacion/grados.service.js';
import { LoggerService } from '../../../common/logger/logger.service.js';

/**
 * @description Módulo de grado escolar que agrupa su controlador y servicio
 */
@Module({
  controllers: [GradosController],
  providers: [GradosService, LoggerService],
  exports: [GradosService],
})
export class GradosModule {}
