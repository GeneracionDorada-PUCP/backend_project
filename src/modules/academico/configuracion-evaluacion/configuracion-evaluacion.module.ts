import { Module } from '@nestjs/common';
import { ConfiguracionEvaluacionController } from './api/configuracion-evaluacion.controller.js';
import { ConfiguracionEvaluacionService } from './aplicacion/configuracion-evaluacion.service.js';

/**
 * @description Módulo del régimen de calificación y su tabla de equivalencias por año escolar
 */
@Module({
  controllers: [ConfiguracionEvaluacionController],
  providers: [ConfiguracionEvaluacionService],
  exports: [ConfiguracionEvaluacionService],
})
export class ConfiguracionEvaluacionModule {}
