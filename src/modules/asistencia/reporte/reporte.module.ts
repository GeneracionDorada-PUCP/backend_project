import { Module } from '@nestjs/common';
import { CompartidoModule } from '../compartido/compartido.module.js';
import { ReporteAsistenciaController } from './api/reporte-asistencia.controller.js';
import { ReporteAsistenciaService } from './aplicacion/reporte-asistencia.service.js';
import { RepositorioReporteAsistencia } from './dominio/puertos/repositorio-reporte-asistencia.js';
import { RepositorioReporteAsistenciaPrisma } from './infraestructura/repositorio-reporte-asistencia.prisma.js';

/**
 * @description Módulo del reporte de asistencia por sección y periodo, con su exportación a Excel.
 */
@Module({
  imports: [CompartidoModule],
  controllers: [ReporteAsistenciaController],
  providers: [
    ReporteAsistenciaService,
    { provide: RepositorioReporteAsistencia, useClass: RepositorioReporteAsistenciaPrisma },
  ],
})
export class ReporteModule {}
