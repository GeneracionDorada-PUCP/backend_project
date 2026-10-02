import { Module } from '@nestjs/common';
import { InstitucionController } from './institucion.controller.js';
import { InstitucionService } from './institucion.service.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';

@Module({
  controllers: [InstitucionController],
  providers: [InstitucionService, PrismaService],
  exports: [InstitucionService],
})
export class InstitucionModule {}
