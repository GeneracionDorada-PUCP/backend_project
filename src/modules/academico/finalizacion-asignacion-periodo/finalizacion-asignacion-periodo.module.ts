import { Module } from '@nestjs/common';
import { CompetenciasExigiblesModule } from '../../estructura-escolar/competencias-exigibles/competencias-exigibles.module.js';
import { ExoneracionesModule } from '../exoneraciones/exoneraciones.module.js';
import { EntregablesModule } from '../entregables/entregables.module.js';
import { FinalizacionAsignacionPeriodoController } from './api/finalizacion-asignacion-periodo.controller.js';
import { FinalizacionAsignacionPeriodoService } from './aplicacion/finalizacion-asignacion-periodo.service.js';
import {
  PROVEEDOR_COMPETENCIAS_EXIGIBLES,
  PROVEEDOR_RESULTADOS_COMPETENCIA,
  VALIDADOR_COBERTURA_HOJAS,
} from './dominio/puertos-finalizacion.js';
import { ProveedorCompetenciasExigiblesPv04 } from './infraestructura/proveedor-competencias-exigibles.pv04.js';
import { ProveedorResultadosCompetenciaPrisma } from './infraestructura/proveedor-resultados-competencia.prisma.js';
import { ValidadorCoberturaHojasPrisma } from './infraestructura/validador-cobertura-hojas.prisma.js';

@Module({
  imports: [CompetenciasExigiblesModule, ExoneracionesModule, EntregablesModule],
  controllers: [FinalizacionAsignacionPeriodoController],
  providers: [
    FinalizacionAsignacionPeriodoService,
    { provide: PROVEEDOR_COMPETENCIAS_EXIGIBLES, useClass: ProveedorCompetenciasExigiblesPv04 },
    { provide: VALIDADOR_COBERTURA_HOJAS, useClass: ValidadorCoberturaHojasPrisma },
    // Provisional hasta integrar el motor de consolidación de A3; solo cambia este enlace.
    { provide: PROVEEDOR_RESULTADOS_COMPETENCIA, useClass: ProveedorResultadosCompetenciaPrisma },
  ],
  exports: [FinalizacionAsignacionPeriodoService],
})
export class FinalizacionAsignacionPeriodoModule {}
