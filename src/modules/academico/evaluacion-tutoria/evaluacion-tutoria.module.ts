import { Module } from '@nestjs/common';
import { EvaluacionTutoriaController } from './api/evaluacion-tutoria.controller.js';
import { EvaluacionTutoriaService } from './aplicacion/evaluacion-tutoria.service.js';

@Module({
  controllers: [EvaluacionTutoriaController],
  providers: [EvaluacionTutoriaService],
  exports: [EvaluacionTutoriaService],
})
export class EvaluacionTutoriaModule {}
