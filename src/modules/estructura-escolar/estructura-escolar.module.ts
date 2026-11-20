import { Module } from '@nestjs/common';
import { AniosEscolaresModule } from './anios-escolares/anios-escolares.module.js';
import { AreasCurricularesModule } from './areas-curriculares/areas-curriculares.module.js';
import { CompetenciasModule } from './competencias/competencias.module.js';
import { ComponentesCurricularesModule } from './componentes-curriculares/componentes-curriculares.module.js';
import { ComponentesGradoModule } from './componentes-grado/componentes-grado.module.js';
import { DocentesComponentesModule } from './docentes-componentes/docentes-componentes.module.js';
import { EspaciosModule } from './espacios/espacios.module.js';
import { GradosModule } from './grados/grados.module.js';
import { InstitucionesModule } from './instituciones/instituciones.module.js';
import { PeriodosAcademicosModule } from './periodos-academicos/periodos-academicos.module.js';
import { PoliticasPromocionModule } from './politicas-promocion/politicas-promocion.module.js';
import { SeccionesGradoAnioModule } from './secciones-grado-anio/secciones-grado-anio.module.js';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';
import { CompetenciasExigiblesModule } from './competencias-exigibles/competencias-exigibles.module.js';

/**
 * @description Módulo agregador del dominio de estructura escolar
 */
@Module({
  imports: [
    AutenticacionModule,
    InstitucionesModule,
    PoliticasPromocionModule,
    AniosEscolaresModule,
    GradosModule,
    SeccionesGradoAnioModule,
    AreasCurricularesModule,
    CompetenciasModule,
    ComponentesCurricularesModule,
    ComponentesGradoModule,
    PeriodosAcademicosModule,
    DocentesComponentesModule,
    CompetenciasExigiblesModule,
    EspaciosModule,
  ],
  exports: [
    InstitucionesModule,
    PoliticasPromocionModule,
    AniosEscolaresModule,
    GradosModule,
    SeccionesGradoAnioModule,
    AreasCurricularesModule,
    CompetenciasModule,
    ComponentesCurricularesModule,
    ComponentesGradoModule,
    PeriodosAcademicosModule,
    DocentesComponentesModule,
    CompetenciasExigiblesModule,
  ],
})
export class EstructuraEscolarModule {}
