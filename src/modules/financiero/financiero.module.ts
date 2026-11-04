
import { Module } from '@nestjs/common';
import { PagosModule } from './pagos/pagos.module.js';
import { ConfiguracionFinancieraModule } from './configuracion-financiera/configuracion-financiera.module.js';

/**
 * @description Módulo agregador del dominio Financiero.
 */
@Module({
  imports: [PagosModule, ConfiguracionFinancieraModule],
  exports: [PagosModule, ConfiguracionFinancieraModule],
})
export class FinancieroModule {}
