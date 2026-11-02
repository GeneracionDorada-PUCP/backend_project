import { Module } from '@nestjs/common';
import { CompetenciasExigiblesModule } from '../../estructura-escolar/competencias-exigibles/competencias-exigibles.module.js';
import { ConsolidacionNotasModule } from '../consolidacion-notas/consolidacion-notas.module.js';
import { EntregablesModule } from '../entregables/entregables.module.js';
import { FinalizacionAsignacionPeriodoController } from './api/finalizacion-asignacion-periodo.controller.js';
import { FinalizacionAsignacionPeriodoService } from './aplicacion/finalizacion-asignacion-periodo.service.js';
import {
  PROVEEDOR_COMPETENCIAS_EXIGIBLES,
  PROVEEDOR_RESULTADOS_COMPETENCIA,
  VALIDADOR_COBERTURA_HOJAS,
} from './dominio/puertos-finalizacion.js';
import { ProveedorCompetenciasExigiblesPv04 } from './infraestructura/proveedor-competencias-exigibles.pv04.js';
import { ProveedorResultadosCompetenciaA3 } from './infraestructura/proveedor-resultados-competencia.a3.js';
import { ValidadorCoberturaHojasPrisma } from './infraestructura/validador-cobertura-hojas.prisma.js';

@Module({
  imports: [CompetenciasExigiblesModule, ConsolidacionNotasModule, EntregablesModule],
  controllers: [FinalizacionAsignacionPeriodoController],
  providers: [
    FinalizacionAsignacionPeriodoService,
    { provide: PROVEEDOR_COMPETENCIAS_EXIGIBLES, useClass: ProveedorCompetenciasExigiblesPv04 },
    { provide: VALIDADOR_COBERTURA_HOJAS, useClass: ValidadorCoberturaHojasPrisma },
    { provide: PROVEEDOR_RESULTADOS_COMPETENCIA, useClass: ProveedorResultadosCompetenciaA3 },
  ],
  exports: [FinalizacionAsignacionPeriodoService],
})
export class FinalizacionAsignacionPeriodoModule {}

