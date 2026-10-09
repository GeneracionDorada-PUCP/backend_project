import { Module } from '@nestjs/common';
import { AnioEscolarModule } from './anio-escolar/anio-escolar.module.js';
import { GradoModule } from './grado/grado.module.js';
import { InstitucionModule } from './institucion/institucion.module.js';
import { PoliticaPromocionModule } from './politica-promocion/politica-promocion.module.js';
import { SeccionGradoAnioModule } from './seccion-grado-anio/seccion-grado-anio.module.js';

/**
 * @description Módulo agregador del dominio de estructura escolar
 */
@Module({
  imports: [
    InstitucionModule,
    PoliticaPromocionModule,
    AnioEscolarModule,
    GradoModule,
    SeccionGradoAnioModule,
  ],
  exports: [
    InstitucionModule,
    PoliticaPromocionModule,
    AnioEscolarModule,
    GradoModule,
    SeccionGradoAnioModule,
  ],
})
export class EstructuraEscolarModule {}
