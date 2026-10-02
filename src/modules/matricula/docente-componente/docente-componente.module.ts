import { Module } from '@nestjs/common';
import { DocenteComponenteController } from './docente-componente.controller.js';
import { DocenteComponenteService } from './docente-componente.service.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';

@Module({
  controllers: [DocenteComponenteController],
  providers: [DocenteComponenteService, PrismaService],
})
export class DocenteComponenteModule {}
