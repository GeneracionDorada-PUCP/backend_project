import { Module } from '@nestjs/common';
import { AsignacionCursoController } from './asignacion-curso.controller.js';
import { AsignacionCursoService } from './asignacion-curso.service.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';

@Module({
  controllers: [AsignacionCursoController],
  providers: [AsignacionCursoService, PrismaService],
})
export class AsignacionCursoModule {}
