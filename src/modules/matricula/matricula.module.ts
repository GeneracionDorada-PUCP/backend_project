import { Module } from '@nestjs/common';
import { DocenteComponenteModule } from './docente-componente/docente-componente.module.js';

@Module({
  imports: [
    DocenteComponenteModule,
  ],
  exports: [
    DocenteComponenteModule,
  ],
})
export class MatriculaModule {}
