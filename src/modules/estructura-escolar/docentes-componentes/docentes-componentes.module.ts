import { Module } from '@nestjs/common';
import { DocentesComponentesController } from './api/docentes-componentes.controller.js';
import { DocentesComponentesService } from './aplicacion/docentes-componentes.service.js';

/**
 * @description Módulo de docente-componente que gestiona la asociación M:N entre docentes y componentes curriculares
 */
@Module({
  controllers: [DocentesComponentesController],
  providers: [DocentesComponentesService],
  exports: [DocentesComponentesService],
})
export class DocentesComponentesModule {}
