import { Module } from '@nestjs/common';
import { PromocionController } from './api/promocion.controller.js';
import { PromocionService } from './aplicacion/promocion.service.js';
import { MatriculaPromocionService } from './aplicacion/matricula-promocion.service.js';
import { PrismaModule } from '../../../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [PromocionController],
  providers: [PromocionService, MatriculaPromocionService],
  exports: [PromocionService],
})
export class PromocionModule {}
