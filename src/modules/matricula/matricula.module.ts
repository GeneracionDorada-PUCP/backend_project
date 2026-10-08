import { Module } from '@nestjs/common';
import { ApoderadosModule } from './apoderados/apoderados.module.js';
import { DocenteComponenteModule } from './docente-componente/docente-componente.module.js';
import { DocentesModule } from './docentes/docentes.module.js';
import { EstudiantesModule } from './estudiantes/estudiantes.module.js';

@Module({
  imports: [
    ApoderadosModule,
    DocenteComponenteModule,
    DocentesModule,
    EstudiantesModule,
  ],
  exports: [
    ApoderadosModule,
    DocenteComponenteModule,
    DocentesModule,
    EstudiantesModule,
  ],
})
export class MatriculaModule {}
