import { Module } from '@nestjs/common';
import { ApoderadosModule } from './apoderados/apoderados.module.js';
import { DocenteComponenteModule } from './docente-componente/docente-componente.module.js';
import { EstudiantesModule } from './estudiantes/estudiantes.module.js';

@Module({
  imports: [
    ApoderadosModule,
    DocenteComponenteModule,
    EstudiantesModule,
  ],
  exports: [
    ApoderadosModule,
    DocenteComponenteModule,
    EstudiantesModule,
  ],
})
export class MatriculaModule {}
