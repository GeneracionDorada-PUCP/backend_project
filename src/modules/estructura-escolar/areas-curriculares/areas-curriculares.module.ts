import { Module } from '@nestjs/common';
import { AreasCurricularesController } from './api/areas-curriculares.controller.js';
import { AreasCurricularesService } from './aplicacion/areas-curriculares.service.js';

/**
 * @description Módulo de área curricular que agrupa su controlador y servicio
 */
@Module({
  controllers: [AreasCurricularesController],
  providers: [AreasCurricularesService],
  exports: [AreasCurricularesService],
})
export class AreasCurricularesModule {}
