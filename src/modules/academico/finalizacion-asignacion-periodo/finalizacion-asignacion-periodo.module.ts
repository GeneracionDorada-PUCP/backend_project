import { Module } from '@nestjs/common';
import { FinalizacionAsignacionPeriodoController } from './api/finalizacion-asignacion-periodo.controller.js';
import { FinalizacionAsignacionPeriodoService } from './aplicacion/finalizacion-asignacion-periodo.service.js';

@Module({
  controllers: [FinalizacionAsignacionPeriodoController],
  providers: [FinalizacionAsignacionPeriodoService],
  exports: [FinalizacionAsignacionPeriodoService],
})
export class FinalizacionAsignacionPeriodoModule {}
