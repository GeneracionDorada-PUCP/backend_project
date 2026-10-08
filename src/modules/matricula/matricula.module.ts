import { Module } from '@nestjs/common';
import { ApoderadosModule } from './apoderados/apoderados.module.js';
import { DocenteComponenteModule } from './docente-componente/docente-componente.module.js';

@Module({
  imports: [
    ApoderadosModule,
    DocenteComponenteModule,
  ],
  exports: [
    ApoderadosModule,
    DocenteComponenteModule,
  ],
})
export class MatriculaModule {}
