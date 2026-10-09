import { Module } from '@nestjs/common';
import { EntregableModule } from './entregable/entregable.module.js';

/**
 * @description Módulo agregador del dominio académico
 */
@Module({
  imports: [EntregableModule],
  exports: [EntregableModule],
})
export class AcademicoModule {}
