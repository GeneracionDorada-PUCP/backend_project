import { Module } from '@nestjs/common';
import { PromocionController } from './api/promocion.controller.js';
import { PromocionService } from './aplicacion/promocion.service.js';
import { MatriculaPromocionService } from './aplicacion/matricula-promocion.service.js';
import { PrismaModule } from '../../../prisma/prisma.module.js';
import { ConsolidacionAnualModule } from '../consolidacion-anual/consolidacion-anual.module.js';

@Module({
  imports: [PrismaModule, ConsolidacionAnualModule],
  controllers: [PromocionController],
  providers: [PromocionService, MatriculaPromocionService],
  exports: [PromocionService],
})
export class PromocionModule {}
