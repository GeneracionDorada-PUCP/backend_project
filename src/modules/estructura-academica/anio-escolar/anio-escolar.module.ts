import { Module } from '@nestjs/common';
import { AnioEscolarController } from './anio-escolar.controller.js';
import { AnioEscolarService } from './anio-escolar.service.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';

@Module({
  controllers: [AnioEscolarController],
  providers: [AnioEscolarService, PrismaService],
  exports: [AnioEscolarService],
})
export class AnioEscolarModule {}
