import { Module } from '@nestjs/common';
import { EstudiantesController } from './api/estudiantes.controller.js';
import { EstudiantesService } from './aplicacion/estudiantes.service.js';

/**
 * @description Módulo de estudiantes que agrupa controlador y servicio del recurso
 */
@Module({
  controllers: [EstudiantesController],
  providers: [EstudiantesService],
  exports: [EstudiantesService],
})
export class EstudiantesModule {}
