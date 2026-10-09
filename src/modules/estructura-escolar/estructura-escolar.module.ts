import { Module } from '@nestjs/common';
import { InstitucionModule } from './institucion/institucion.module.js';
import { PoliticaPromocionModule } from './politica-promocion/politica-promocion.module.js';

/**
 * @description Módulo agregador del dominio de estructura escolar
 */
@Module({
  imports: [InstitucionModule, PoliticaPromocionModule],
  exports: [InstitucionModule, PoliticaPromocionModule],
})
export class EstructuraEscolarModule {}
