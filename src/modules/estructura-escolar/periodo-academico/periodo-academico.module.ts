import { Module } from '@nestjs/common';
import { PeriodoAcademicoController } from './api/periodo-academico.controller.js';
import { PeriodoAcademicoService } from './aplicacion/periodo-academico.service.js';

/**
 * @description Módulo de periodo académico que agrupa su controlador y servicio
 */
@Module({
  controllers: [PeriodoAcademicoController],
  providers: [PeriodoAcademicoService],
  exports: [PeriodoAcademicoService],
})
export class PeriodoAcademicoModule {}
