import { Module } from '@nestjs/common';
import { ComponenteCurricularController } from './api/componente-curricular.controller.js';
import { ComponenteCurricularService } from './aplicacion/componente-curricular.service.js';

/**
 * @description Módulo de componente curricular que agrupa su controlador y servicio
 */
@Module({
  controllers: [ComponenteCurricularController],
  providers: [ComponenteCurricularService],
  exports: [ComponenteCurricularService],
})
export class ComponenteCurricularModule {}
