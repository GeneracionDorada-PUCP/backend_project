import { Module } from '@nestjs/common';
import { CompartidoModule } from '../compartido/compartido.module.js';
import { AsistenciaController } from './api/asistencia.controller.js';
import { ConsultaAsistenciaService } from './aplicacion/consulta-asistencia.service.js';
import { ContextoAsistenciaService } from './aplicacion/contexto-asistencia.service.js';
import { RegistroAsistenciaService } from './aplicacion/registro-asistencia.service.js';
import { RepositorioAsistencia } from './dominio/puertos/repositorio-asistencia.js';
import { RepositorioAsistenciaPrisma } from './infraestructura/repositorio-asistencia.prisma.js';

/**
 * @description Módulo de la asistencia diaria: el tutor de una sección la registra y la corrige el
 * mismo día; los días pasados quedan de solo lectura.
 */
@Module({
  imports: [CompartidoModule],
  controllers: [AsistenciaController],
  providers: [
    ContextoAsistenciaService,
    ConsultaAsistenciaService,
    RegistroAsistenciaService,
    { provide: RepositorioAsistencia, useClass: RepositorioAsistenciaPrisma },
  ],
})
export class RegistroDiarioModule {}
