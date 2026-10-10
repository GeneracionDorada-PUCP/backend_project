import { Module } from '@nestjs/common';
import { PoliticasPromocionController } from './api/politicas-promocion.controller.js';
import { PoliticasPromocionService } from './aplicacion/politicas-promocion.service.js';

/**
 * @description Módulo de política de promoción que agrupa controlador y servicio
 */
@Module({
  controllers: [PoliticasPromocionController],
  providers: [PoliticasPromocionService],
  exports: [PoliticasPromocionService],
})
export class PoliticasPromocionModule {}
