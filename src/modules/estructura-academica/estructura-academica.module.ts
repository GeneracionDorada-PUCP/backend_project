import { Module } from '@nestjs/common';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';
import { CompetenciaModule } from './competencia/competencia.module.js';
import { ComponenteCurricularModule } from './componente-curricular/componente-curricular.module.js';
import { PeriodoAcademicoModule } from './periodo-academico/periodo-academico.module.js';

@Module({
  imports: [
    AsignacionCursoModule,
    CompetenciaModule,
    ComponenteCurricularModule,
    PeriodoAcademicoModule,
  ],
  exports: [
    AsignacionCursoModule,
    CompetenciaModule,
    ComponenteCurricularModule,
    PeriodoAcademicoModule,
  ],
})
export class EstructuraAcademicaModule {}

