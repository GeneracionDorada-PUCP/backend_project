import { Module } from '@nestjs/common';
import { CompetenciaController } from './api/competencia.controller.js';
import { CompetenciaService } from './aplicacion/competencia.service.js';

/**
 * @description Módulo de competencia curricular que agrupa su controlador y servicio
 */
@Module({
  controllers: [CompetenciaController],
  providers: [CompetenciaService],
  exports: [CompetenciaService],
})
export class CompetenciaModule {}
