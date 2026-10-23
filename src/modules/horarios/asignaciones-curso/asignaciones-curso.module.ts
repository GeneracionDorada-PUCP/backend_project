import { Module } from '@nestjs/common';
import { AsignacionesCursoController } from './api/asignaciones-curso.controller.js';
import { AsignacionesCursoService } from './aplicacion/asignaciones-curso.service.js';

/**
 * @description Módulo de asignación de curso que vincula horarios, docentes y componentes curriculares
 */
@Module({
  controllers: [AsignacionesCursoController],
  providers: [AsignacionesCursoService],
  exports: [AsignacionesCursoService],
})
export class AsignacionesCursoModule {}
