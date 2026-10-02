import { Module } from '@nestjs/common';
import { SeccionGradoAnioController } from './seccion-grado-anio.controller.js';
import { SeccionGradoAnioService } from './seccion-grado-anio.service.js';

@Module({
  controllers: [SeccionGradoAnioController],
  providers: [SeccionGradoAnioService],
  exports: [SeccionGradoAnioService],
})
export class SeccionGradoAnioModule {}
