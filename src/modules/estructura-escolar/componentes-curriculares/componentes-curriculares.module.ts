import { Module } from '@nestjs/common';
import { ComponentesCurricularesController } from './api/componentes-curriculares.controller.js';
import { ComponentesCurricularesService } from './aplicacion/componentes-curriculares.service.js';

/**
 * @description Módulo de componente curricular que agrupa su controlador y servicio
 */
@Module({
  controllers: [ComponentesCurricularesController],
  providers: [ComponentesCurricularesService],
  exports: [ComponentesCurricularesService],
})
export class ComponentesCurricularesModule {}
