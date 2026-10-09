import { Module } from '@nestjs/common';
import { EntregableModule } from './entregable/entregable.module.js';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';

/**
 * @description Módulo agregador del dominio académico
 */
@Module({
  imports: [
    AutenticacionModule,
    EntregableModule,
  ],
  exports: [EntregableModule],
})
export class AcademicoModule {}
