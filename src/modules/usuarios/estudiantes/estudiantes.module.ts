import { Module } from '@nestjs/common';
import { EstudiantesController } from './api/estudiantes.controller.js';
import { EstudiantesService } from './aplicacion/estudiantes.service.js';
import { ConsultaMatriculaVigente } from './dominio/consulta-matricula-vigente.js';
import { ConsultaMatriculaVigentePrisma } from './infraestructura/consulta-matricula-vigente.prisma.js';

/**
 * @description Módulo de estudiantes que agrupa controlador y servicio del recurso
 */
@Module({
  controllers: [EstudiantesController],
  providers: [
    EstudiantesService,
    { provide: ConsultaMatriculaVigente, useClass: ConsultaMatriculaVigentePrisma },
  ],
  exports: [EstudiantesService],
})
export class EstudiantesModule {}
