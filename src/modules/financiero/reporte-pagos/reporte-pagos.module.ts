import { Module } from '@nestjs/common';
import { ReportePagosController } from './api/reporte-pagos.controller.js';
import { ReportePagosService } from './aplicacion/reporte-pagos.service.js';

/**
 * @description Submódulo del reporte de pagos de pensiones y actividades (AD-H12)
 */
@Module({
  controllers: [ReportePagosController],
  providers: [ReportePagosService],
  exports: [ReportePagosService],
})
export class ReportePagosModule {}
