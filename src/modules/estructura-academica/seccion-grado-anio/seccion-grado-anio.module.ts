import { Module } from '@nestjs/common';
import { SeccionGradoAnioController } from './seccion-grado-anio.controller.js';
import { SeccionGradoAnioService } from './seccion-grado-anio.service.js';
import { LoggerService } from '../../../common/logger/logger.service.js';

@Module({
  controllers: [SeccionGradoAnioController],
  providers: [SeccionGradoAnioService, LoggerService],
  exports: [SeccionGradoAnioService],
})
export class SeccionGradoAnioModule {}
