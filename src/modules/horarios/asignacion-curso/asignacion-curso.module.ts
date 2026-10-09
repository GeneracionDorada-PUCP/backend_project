import { Module } from '@nestjs/common';
import { AsignacionCursoController } from './api/asignacion-curso.controller.js';
import { AsignacionCursoService } from './aplicacion/asignacion-curso.service.js';

/**
 * @description Módulo de asignación de curso que vincula horarios, docentes y componentes curriculares
 */
@Module({
  controllers: [AsignacionCursoController],
  providers: [AsignacionCursoService],
  exports: [AsignacionCursoService],
})
export class AsignacionCursoModule {}
