import { Module } from '@nestjs/common';
import { RepositorioSeccionTutor } from './dominio/puertos/repositorio-seccion-tutor.js';
import { RepositorioSeccionTutorPrisma } from './infraestructura/repositorio-seccion-tutor.prisma.js';

/**
 * @description Lo que comparten el registro diario y el reporte de asistencia: la búsqueda de la sección
 * que tutorea una cuenta.
 */
@Module({
  providers: [{ provide: RepositorioSeccionTutor, useClass: RepositorioSeccionTutorPrisma }],
  exports: [RepositorioSeccionTutor],
})
export class CompartidoModule {}
