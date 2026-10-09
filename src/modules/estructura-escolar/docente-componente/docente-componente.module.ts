import { Module } from '@nestjs/common';
import { DocenteComponenteController } from './api/docente-componente.controller.js';
import { DocenteComponenteService } from './aplicacion/docente-componente.service.js';

/**
 * @description Módulo de docente-componente que gestiona la asociación M:N entre docentes y componentes curriculares
 */
@Module({
  controllers: [DocenteComponenteController],
  providers: [DocenteComponenteService],
  exports: [DocenteComponenteService],
})
export class DocenteComponenteModule {}
