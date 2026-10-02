import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { PrismaModule } from './database/prisma.module.js';
import { EstudiantesController } from './estudiantes/estudiantes.controller.js';
import { EstudiantesService } from './estudiantes/estudiantes.service.js';
import { EstudiantesModule } from './estudiantes/estudiantes.module.js';
import { ApoderadosModule } from './apoderados/apoderados.module.js';
import { ApoderadosController } from './apoderados/apoderados.controller.js';
import { ApoderadosService } from './apoderados/apoderados.service.js';
import { PrismaService } from './database/prisma.service.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [PrismaModule, EstudiantesModule, ApoderadosModule],
  controllers: [EstudiantesController, ApoderadosController],
  providers: [EstudiantesService, ApoderadosService],
})
export class AppModule {}
