import { Module } from '@nestjs/common';
import { EntregableModule } from './entregable/entregable.module.js';

@Module({
  imports: [EntregableModule],
  exports: [EntregableModule],
})
export class EvaluacionModule {}
