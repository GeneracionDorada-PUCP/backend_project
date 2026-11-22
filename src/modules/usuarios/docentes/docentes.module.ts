import { Module } from '@nestjs/common';
import { LoggerService } from '../../../common/logger/logger.service.js';
import { DocentesController } from './api/docentes.controller.js';
import { AsignacionesDocenteService } from './aplicacion/asignaciones-docente.service.js';
import { DocentesService } from './aplicacion/docentes.service.js';
import { TutoriasDocenteService } from './aplicacion/tutorias-docente.service.js';
import { RepositorioCargaDocente } from './dominio/puertos/repositorio-carga-docente.js';
import { RepositorioDocentes } from './dominio/puertos/repositorio-docentes.js';
import { RepositorioCargaDocentePrisma } from './infraestructura/repositorio-carga-docente.prisma.js';
import { RepositorioDocentesPrisma } from './infraestructura/repositorio-docentes.prisma.js';

/**
 * @description Submódulo del recurso docentes: consulta y edición, su carga lectiva y sus tutorías. La carga se sirve
 * con una memoria de 60 segundos que la edición del docente invalida.
 */
@Module({
  controllers: [DocentesController],
  providers: [
    DocentesService,
    AsignacionesDocenteService,
    TutoriasDocenteService,
    LoggerService,
    { provide: RepositorioDocentes, useClass: RepositorioDocentesPrisma },
    { provide: RepositorioCargaDocente, useClass: RepositorioCargaDocentePrisma },
  ],
  exports: [DocentesService],
})
export class DocentesModule {}
