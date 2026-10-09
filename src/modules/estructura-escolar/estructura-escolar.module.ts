import { Module } from '@nestjs/common';
import { AnioEscolarModule } from './anio-escolar/anio-escolar.module.js';
import { InstitucionModule } from './institucion/institucion.module.js';
import { PoliticaPromocionModule } from './politica-promocion/politica-promocion.module.js';

/**
 * @description Módulo agregador del dominio de estructura escolar
 */
@Module({
  imports: [InstitucionModule, PoliticaPromocionModule, AnioEscolarModule],
  exports: [InstitucionModule, PoliticaPromocionModule, AnioEscolarModule],
})
export class EstructuraEscolarModule {}
