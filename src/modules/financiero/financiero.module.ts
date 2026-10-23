import { Module } from '@nestjs/common';
import { PagosModule } from './pagos/pagos.module.js';

/**
 * @description Módulo agregador del dominio Financiero
 */
@Module({
  imports: [PagosModule],
  exports: [PagosModule],
})
export class FinancieroModule {}
