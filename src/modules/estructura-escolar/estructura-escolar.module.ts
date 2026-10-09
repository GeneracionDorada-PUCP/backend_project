import { Module } from '@nestjs/common';
import { AnioEscolarModule } from './anio-escolar/anio-escolar.module.js';
import { GradoModule } from './grado/grado.module.js';
import { InstitucionModule } from './institucion/institucion.module.js';
import { PoliticaPromocionModule } from './politica-promocion/politica-promocion.module.js';

/**
 * @description Módulo agregador del dominio de estructura escolar
 */
@Module({
  imports: [InstitucionModule, PoliticaPromocionModule, AnioEscolarModule, GradoModule],
  exports: [InstitucionModule, PoliticaPromocionModule, AnioEscolarModule, GradoModule],
})
export class EstructuraEscolarModule {}
