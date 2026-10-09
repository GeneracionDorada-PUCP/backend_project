import { Module } from '@nestjs/common';
import { SeccionGradoAnioController } from './api/seccion-grado-anio.controller.js';
import { SeccionGradoAnioService } from './aplicacion/seccion-grado-anio.service.js';
import { LoggerService } from '../../../common/logger/logger.service.js';

/**
 * @description Módulo de sección grado año que agrupa su controlador y servicio
 */
@Module({
  controllers: [SeccionGradoAnioController],
  providers: [SeccionGradoAnioService, LoggerService],
  exports: [SeccionGradoAnioService],
})
export class SeccionGradoAnioModule {}
