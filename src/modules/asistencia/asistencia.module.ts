import { Module } from '@nestjs/common';
import { RegistroDiarioModule } from './registro-diario/registro-diario.module.js';
import { ReporteModule } from './reporte/reporte.module.js';
import { JustificacionesModule } from './justificaciones/justificaciones.module.js';

/**
 * @description Módulo agregador de la asistencia de estudiantes: el registro diario del tutor y su
 * reporte por periodo.
 */
@Module({
  imports: [RegistroDiarioModule, ReporteModule, JustificacionesModule],
})
export class AsistenciaModule {}
