import { Module } from '@nestjs/common';
import { ApoderadosModule } from './apoderados/apoderados.module.js';
import { DocentesModule } from './docentes/docentes.module.js';
import { EstudiantesModule } from './estudiantes/estudiantes.module.js';
import { PersonasModule } from './personas/personas.module.js';
import { RolesModule } from './roles/roles.module.js';

/**
 * @description Modulo agregador del dominio de usuarios que agrupa sus submodulos
 */
@Module({
  imports: [PersonasModule, DocentesModule, EstudiantesModule, ApoderadosModule, RolesModule],
  exports: [PersonasModule, DocentesModule, EstudiantesModule, ApoderadosModule, RolesModule],
})
export class UsuariosModule {}
