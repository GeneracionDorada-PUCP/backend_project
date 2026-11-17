import { Module } from '@nestjs/common';
import { AdministrativosModule } from './administrativos/administrativos.module.js';
import { ApoderadosModule } from './apoderados/apoderados.module.js';
import { DocentesModule } from './docentes/docentes.module.js';
import { EstudiantesModule } from './estudiantes/estudiantes.module.js';
import { PersonasModule } from './personas/personas.module.js';
import { VinculosModule } from './vinculos/vinculos.module.js';

/**
 * @description Modulo agregador del dominio de usuarios que agrupa sus submodulos: un submódulo por recurso
 * (personas, docentes, estudiantes, apoderados y administrativos) más los vínculos entre estudiantes y apoderados.
 */
@Module({
  imports: [
    PersonasModule,
    DocentesModule,
    EstudiantesModule,
    ApoderadosModule,
    AdministrativosModule,
    VinculosModule,
  ],
  exports: [
    PersonasModule,
    DocentesModule,
    EstudiantesModule,
    ApoderadosModule,
    AdministrativosModule,
    VinculosModule,
  ],
})
export class UsuariosModule {}
