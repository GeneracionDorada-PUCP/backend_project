import { Module } from '@nestjs/common';
import { AreaCurricularModule } from './area-curricular/area-curricular.module.js';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';
import { CompetenciaModule } from './competencia/competencia.module.js';
import { ComponenteCurricularModule } from './componente-curricular/componente-curricular.module.js';
import { PeriodoAcademicoModule } from './periodo-academico/periodo-academico.module.js';

@Module({
  imports: [
    AreaCurricularModule,
    AsignacionCursoModule,
    CompetenciaModule,
    ComponenteCurricularModule,
    PeriodoAcademicoModule,
  ],
  exports: [
    AreaCurricularModule,
    AsignacionCursoModule,
    CompetenciaModule,
    ComponenteCurricularModule,
    PeriodoAcademicoModule,
  ],
})
export class EstructuraAcademicaModule {}
