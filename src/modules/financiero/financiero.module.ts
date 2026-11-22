import { Module } from '@nestjs/common';
import { CobrosAdicionalesModule } from './cobros-adicionales/cobros-adicionales.module.js';
import { ConfiguracionFinancieraModule } from './configuracion-financiera/configuracion-financiera.module.js';
import { PagosModule } from './pagos/pagos.module.js';
import { ReportePagosModule } from './reporte-pagos/reporte-pagos.module.js';

/**
 * @description Módulo agregador del dominio Financiero: pagos en línea, configuración
 * financiera, cobros adicionales por actividades (AD-H11) y reporte de pagos (AD-H12).
 */
@Module({
  imports: [
    PagosModule,
    ConfiguracionFinancieraModule,
    CobrosAdicionalesModule,
    ReportePagosModule,
  ],
  exports: [
    PagosModule,
    ConfiguracionFinancieraModule,
    CobrosAdicionalesModule,
    ReportePagosModule,
  ],
})
export class FinancieroModule {}
