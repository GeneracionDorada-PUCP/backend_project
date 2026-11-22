import { Module } from '@nestjs/common';
import { CobrosAdicionalesController } from './api/cobros-adicionales.controller.js';
import { CobrosAdicionalesService } from './aplicacion/cobros-adicionales.service.js';

/**
 * @description Submódulo de cobros adicionales por actividades (AD-H11)
 */
@Module({
  controllers: [CobrosAdicionalesController],
  providers: [CobrosAdicionalesService],
  exports: [CobrosAdicionalesService],
})
export class CobrosAdicionalesModule {}
