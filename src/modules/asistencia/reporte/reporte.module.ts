import { Module } from '@nestjs/common';
import { CompartidoModule } from '../compartido/compartido.module.js';

/**
 * @description Módulo del reporte de asistencia por sección y periodo, con su exportación a Excel.
 */
@Module({
  imports: [CompartidoModule],
})
export class ReporteModule {}
