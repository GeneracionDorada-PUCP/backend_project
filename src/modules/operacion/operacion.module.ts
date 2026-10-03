import { Module } from '@nestjs/common';
import { HorarioModule } from './horario/horario.module.js';

@Module({
  imports: [HorarioModule],
  exports: [HorarioModule],
})
export class OperacionModule {}
