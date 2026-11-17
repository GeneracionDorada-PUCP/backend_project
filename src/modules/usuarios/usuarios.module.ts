import { Module } from '@nestjs/common';
import { AdministrativosModule } from './administrativos/administrativos.module.js';
import { ApoderadosModule } from './apoderados/apoderados.module.js';
import { DocentesModule } from './docentes/docentes.module.js';
import { EstudiantesModule } from './estudiantes/estudiantes.module.js';
import { PersonasModule } from './personas/personas.module.js';
import { VinculosModule } from './vinculos/vinculos.module.js';
import { RolesModule } from './roles/roles.module.js';

/**
 * @description Modulo agregador del dominio de usuarios que agrupa sus submodulos
 */
@Module({
  imports: [
    PersonasModule,
    DocentesModule,
    EstudiantesModule,
    ApoderadosModule,
    RolesModule,
    AdministrativosModule,
    VinculosModule,
  ],
  exports: [
    PersonasModule,
    DocentesModule,
    EstudiantesModule,
    ApoderadosModule,
    RolesModule,
    AdministrativosModule,
  ],
})
export class UsuariosModule {}
