import { Module } from '@nestjs/common';
import { EntregableController } from './api/entregable.controller.js';
import { EntregableService } from './aplicacion/entregable.service.js';

/**
 * @description Módulo de entregable que gestiona las tareas, evaluaciones y actividades académicas
 */
@Module({
  controllers: [EntregableController],
  providers: [EntregableService],
  exports: [EntregableService],
})
export class EntregableModule {}
