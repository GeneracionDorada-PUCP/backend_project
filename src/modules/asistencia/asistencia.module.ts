import { Module } from '@nestjs/common';
import { AsistenciaController } from './api/asistencia.controller.js';
import { AsistenciaService } from './aplicacion/asistencia.service.js';
import { RepositorioAsistencia } from './dominio/puertos/repositorio-asistencia.js';
import { RepositorioAsistenciaPrisma } from './infraestructura/repositorio-asistencia.prisma.js';

/**
 * @description Módulo de la asistencia diaria: el tutor de una sección la registra y la corrige el
 * mismo día; los días pasados quedan de solo lectura.
 */
@Module({
  controllers: [AsistenciaController],
  providers: [
    AsistenciaService,
    { provide: RepositorioAsistencia, useClass: RepositorioAsistenciaPrisma },
  ],
})
export class AsistenciaModule {}
