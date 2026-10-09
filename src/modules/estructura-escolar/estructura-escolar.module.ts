import { Module } from '@nestjs/common';
import { AnioEscolarModule } from './anio-escolar/anio-escolar.module.js';
import { AreaCurricularModule } from './area-curricular/area-curricular.module.js';
import { CompetenciaModule } from './competencia/competencia.module.js';
import { ComponenteCurricularModule } from './componente-curricular/componente-curricular.module.js';
import { ComponenteGradoModule } from './componente-grado/componente-grado.module.js';
import { DocenteComponenteModule } from './docente-componente/docente-componente.module.js';
import { GradoModule } from './grado/grado.module.js';
import { InstitucionModule } from './institucion/institucion.module.js';
import { PeriodoAcademicoModule } from './periodo-academico/periodo-academico.module.js';
import { PoliticaPromocionModule } from './politica-promocion/politica-promocion.module.js';
import { SeccionGradoAnioModule } from './seccion-grado-anio/seccion-grado-anio.module.js';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';

/**
 * @description Módulo agregador del dominio de estructura escolar
 */
@Module({
  imports: [
    AutenticacionModule,
    InstitucionModule,
    PoliticaPromocionModule,
    AnioEscolarModule,
    GradoModule,
    SeccionGradoAnioModule,
    AreaCurricularModule,
    CompetenciaModule,
    ComponenteCurricularModule,
    ComponenteGradoModule,
    PeriodoAcademicoModule,
    DocenteComponenteModule,
  ],
  exports: [
    InstitucionModule,
    PoliticaPromocionModule,
    AnioEscolarModule,
    GradoModule,
    SeccionGradoAnioModule,
    AreaCurricularModule,
    CompetenciaModule,
    ComponenteCurricularModule,
    ComponenteGradoModule,
    PeriodoAcademicoModule,
    DocenteComponenteModule,
  ],
})
export class EstructuraEscolarModule {}
