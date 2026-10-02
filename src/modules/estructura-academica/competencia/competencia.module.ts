import { Module } from '@nestjs/common';
import { CompetenciaService } from './competencia.service.js';
import { CompetenciaController } from './competencia.controller.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';

@Module({
  controllers: [CompetenciaController],
  providers: [CompetenciaService, PrismaService],
})
export class CompetenciaModule {}
