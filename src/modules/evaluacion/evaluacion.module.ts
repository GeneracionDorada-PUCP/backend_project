import { Module } from '@nestjs/common';
import { EntregableModule } from './entregable/entregable.module.js';
import { PoliticaPromocionModule } from './politica-promocion/politica-promocion.module.js';

@Module({
  imports: [EntregableModule, PoliticaPromocionModule],
  exports: [EntregableModule, PoliticaPromocionModule],
})
export class EvaluacionModule {}
