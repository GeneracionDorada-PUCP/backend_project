import { Module } from '@nestjs/common';
import { AreaCurricularService } from './area-curricular.service.js';
import { AreaCurricularController } from './area-curricular.controller.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';

@Module({
  controllers: [AreaCurricularController],
  providers: [AreaCurricularService, PrismaService],
})
export class AreaCurricularModule {}
