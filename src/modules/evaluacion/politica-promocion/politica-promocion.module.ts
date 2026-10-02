import { Module } from '@nestjs/common';
import { PoliticaPromocionController } from './politica-promocion.controller.js';
import { PoliticaPromocionService } from './politica-promocion.service.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';

@Module({
  controllers: [PoliticaPromocionController],
  providers: [PoliticaPromocionService, PrismaService],
  exports: [PoliticaPromocionService],
})
export class PoliticaPromocionModule {}
