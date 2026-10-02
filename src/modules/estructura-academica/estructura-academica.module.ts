import { Module } from '@nestjs/common';
import { AnioEscolarModule } from './anio-escolar/anio-escolar.module.js';
import { AreaCurricularModule } from './area-curricular/area-curricular.module.js';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';
import { CompetenciaModule } from './competencia/competencia.module.js';
import { ComponenteCurricularModule } from './componente-curricular/componente-curricular.module.js';
import { GradoModule } from './grado/grado.module.js';
import { PeriodoAcademicoModule } from './periodo-academico/periodo-academico.module.js';
import { SeccionGradoAnioModule } from './seccion-grado-anio/seccion-grado-anio.module.js';

@Module({
  imports: [
    AnioEscolarModule,
    AreaCurricularModule,
    AsignacionCursoModule,
    CompetenciaModule,
    ComponenteCurricularModule,
    GradoModule,
    PeriodoAcademicoModule,
    SeccionGradoAnioModule,
  ],
  exports: [
    AnioEscolarModule,
    AreaCurricularModule,
    AsignacionCursoModule,
    CompetenciaModule,
    ComponenteCurricularModule,
    GradoModule,
    PeriodoAcademicoModule,
    SeccionGradoAnioModule,
  ],
})
export class EstructuraAcademicaModule {}
