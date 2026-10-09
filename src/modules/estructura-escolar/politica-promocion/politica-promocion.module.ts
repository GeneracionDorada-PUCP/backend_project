import { Module } from '@nestjs/common';
import { PoliticaPromocionController } from './api/politica-promocion.controller.js';
import { PoliticaPromocionService } from './aplicacion/politica-promocion.service.js';

/**
 * @description Módulo de política de promoción que agrupa controlador y servicio
 */
@Module({
  controllers: [PoliticaPromocionController],
  providers: [PoliticaPromocionService],
  exports: [PoliticaPromocionService],
})
export class PoliticaPromocionModule {}
