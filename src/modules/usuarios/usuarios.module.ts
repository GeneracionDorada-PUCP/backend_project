import { Module } from '@nestjs/common';
import { PersonasModule } from './personas/personas.module.js';

/**
 * @description Modulo agregador del dominio de usuarios que agrupa sus submodulos
 */
@Module({
  imports: [PersonasModule],
  exports: [PersonasModule],
})
export class UsuariosModule {}
