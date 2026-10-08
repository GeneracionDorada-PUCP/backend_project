import { Module } from '@nestjs/common';
import { DocentesModule } from './docentes/docentes.module.js';
import { PersonasModule } from './personas/personas.module.js';

/**
 * @description Modulo agregador del dominio de usuarios que agrupa sus submodulos
 */
@Module({
  imports: [PersonasModule, DocentesModule],
  exports: [PersonasModule, DocentesModule],
})
export class UsuariosModule {}
