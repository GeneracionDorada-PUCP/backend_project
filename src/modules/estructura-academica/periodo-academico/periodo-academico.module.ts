import { Module } from '@nestjs/common';
import { PeriodoAcademicoController } from './periodo-academico.controller.js';
import { PeriodoAcademicoService } from './periodo-academico.service.js';
import { PrismaModule } from '../../../infrastructure/prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [PeriodoAcademicoController],
  providers: [PeriodoAcademicoService],
  exports: [PeriodoAcademicoService],
})
export class PeriodoAcademicoModule {}
