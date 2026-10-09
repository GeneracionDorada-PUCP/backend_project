import { Module } from '@nestjs/common';
import { AreaCurricularController } from './api/area-curricular.controller.js';
import { AreaCurricularService } from './aplicacion/area-curricular.service.js';

/**
 * @description Módulo de área curricular que agrupa su controlador y servicio
 */
@Module({
  controllers: [AreaCurricularController],
  providers: [AreaCurricularService],
  exports: [AreaCurricularService],
})
export class AreaCurricularModule {}
