import { Module } from '@nestjs/common';
import { EntregablesController } from './api/entregables.controller.js';
import { EntregablesService } from './aplicacion/entregables.service.js';
import { CoberturaEntregablesService } from './aplicacion/cobertura-entregables.service.js';
import { EstructuraEscolarModule } from '../../estructura-escolar/estructura-escolar.module.js';

/**
 * @description Módulo de entregable que gestiona las tareas, evaluaciones y actividades académicas
 */
@Module({
  imports: [EstructuraEscolarModule],
  controllers: [EntregablesController],
  providers: [EntregablesService, CoberturaEntregablesService],
  exports: [EntregablesService, CoberturaEntregablesService],
})
export class EntregablesModule {}
