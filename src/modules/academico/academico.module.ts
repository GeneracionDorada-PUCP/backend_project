import { Module } from '@nestjs/common';
import { EntregablesModule } from './entregables/entregables.module.js';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';

/**
 * @description Módulo agregador del dominio académico
 */
@Module({
  imports: [
    AutenticacionModule,
    EntregablesModule,
  ],
  exports: [EntregablesModule],
})
export class AcademicoModule {}
