import { Module } from '@nestjs/common';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';

@Module({
  imports: [
    AsignacionCursoModule,
  ],
  exports: [
    AsignacionCursoModule,
  ],
})
export class EstructuraAcademicaModule {}




