import { Module } from '@nestjs/common';
import { SeccionesGradoAnioController } from './api/secciones-grado-anio.controller.js';
import { SeccionesGradoAnioService } from './aplicacion/secciones-grado-anio.service.js';
import { LoggerService } from '../../../common/logger/logger.service.js';

/**
 * @description Módulo de sección grado año que agrupa su controlador y servicio
 */
@Module({
  controllers: [SeccionesGradoAnioController],
  providers: [SeccionesGradoAnioService, LoggerService],
  exports: [SeccionesGradoAnioService],
})
export class SeccionesGradoAnioModule {}
