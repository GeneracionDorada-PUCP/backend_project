import { Module } from '@nestjs/common';
import { CompetenciasController } from './api/competencias.controller.js';
import { CompetenciasService } from './aplicacion/competencias.service.js';

/**
 * @description Módulo de competencia curricular que agrupa su controlador y servicio
 */
@Module({
  controllers: [CompetenciasController],
  providers: [CompetenciasService],
  exports: [CompetenciasService],
})
export class CompetenciasModule {}
