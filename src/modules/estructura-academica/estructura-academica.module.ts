import { Module } from '@nestjs/common';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';
import { PeriodoAcademicoModule } from './periodo-academico/periodo-academico.module.js';

@Module({
  imports: [
    AsignacionCursoModule,
    PeriodoAcademicoModule,
  ],
  exports: [
    AsignacionCursoModule,
    PeriodoAcademicoModule,
  ],
})
export class EstructuraAcademicaModule {}



