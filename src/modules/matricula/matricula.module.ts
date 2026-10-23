import { Module } from '@nestjs/common';
import { MatriculasModule } from './matriculas/matriculas.module.js';
import { PortalApoderadoModule } from './portal-apoderado/portal-apoderado.module.js';

/**
 * @description Módulo agregador del dominio de Matrícula: proceso de matrícula del
 * administrador y portal del apoderado
 */
@Module({
  imports: [MatriculasModule, PortalApoderadoModule],
  exports: [MatriculasModule, PortalApoderadoModule],
})
export class MatriculaModule {}
