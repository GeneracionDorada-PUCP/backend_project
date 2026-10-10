import { Module } from '@nestjs/common';
import { PeriodosAcademicosController } from './api/periodos-academicos.controller.js';
import { PeriodosAcademicosService } from './aplicacion/periodos-academicos.service.js';

/**
 * @description Módulo de periodo académico que agrupa su controlador y servicio
 */
@Module({
  controllers: [PeriodosAcademicosController],
  providers: [PeriodosAcademicosService],
  exports: [PeriodosAcademicosService],
})
export class PeriodosAcademicosModule {}
