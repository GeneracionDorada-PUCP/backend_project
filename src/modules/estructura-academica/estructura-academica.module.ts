import { Module } from '@nestjs/common';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';
import { ComponenteCurricularModule } from './componente-curricular/componente-curricular.module.js';
import { PeriodoAcademicoModule } from './periodo-academico/periodo-academico.module.js';

@Module({
  imports: [
    AsignacionCursoModule,
    ComponenteCurricularModule,
    PeriodoAcademicoModule,
  ],
  exports: [
    AsignacionCursoModule,
    ComponenteCurricularModule,
    PeriodoAcademicoModule,
  ],
})
export class EstructuraAcademicaModule {}


