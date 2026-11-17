import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../../auditoria/auditoria.module.js';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';
import { VinculosModule } from '../vinculos/vinculos.module.js';
import { EstudiantesController } from './api/estudiantes.controller.js';
import { EstudiantesVinculosController } from './api/estudiantes-vinculos.controller.js';
import { RegistrarEstudianteController } from './api/registrar-estudiante.controller.js';
import { EstudiantesService } from './aplicacion/estudiantes.service.js';
import { RegistrarEstudianteService } from './aplicacion/registrar-estudiante.service.js';
import { ConsultaMatriculaVigente } from './dominio/consulta-matricula-vigente.js';
import { RepositorioEstudiantes } from './dominio/puertos/repositorio-estudiantes.js';
import { ConsultaMatriculaVigentePrisma } from './infraestructura/consulta-matricula-vigente.prisma.js';
import { RepositorioEstudiantesPrisma } from './infraestructura/repositorio-estudiantes.prisma.js';

/**
 * @description Submódulo del recurso estudiantes: consulta y edición, alta de estudiantes con sus apoderados (TR-H09)
 * y los vínculos con sus apoderados. Importa Auditoría para registrar cada cambio, Autenticación para dar cuenta a los
 * apoderados nuevos y Vínculos para sus reglas.
 *
 * El orden de los controladores importa: los dos primeros declaran `GET /estudiantes/buscar` y `POST /estudiantes`
 * y deben registrarse antes que `EstudiantesController`, cuyo `GET /estudiantes/:id` capturaría `buscar`.
 */
@Module({
  imports: [AuditoriaModule, AutenticacionModule, VinculosModule],
  controllers: [
    EstudiantesVinculosController,
    RegistrarEstudianteController,
    EstudiantesController,
  ],
  providers: [
    EstudiantesService,
    RegistrarEstudianteService,
    { provide: RepositorioEstudiantes, useClass: RepositorioEstudiantesPrisma },
    { provide: ConsultaMatriculaVigente, useClass: ConsultaMatriculaVigentePrisma },
  ],
  exports: [EstudiantesService],
})
export class EstudiantesModule {}
