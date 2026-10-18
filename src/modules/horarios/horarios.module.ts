import { Module } from '@nestjs/common';
import { ArmadoHorariosModule } from './armado-horarios/armado-horarios.module.js';

/**
 * @description Módulo agregador del dominio de horarios. El armado de horarios por sección vive en
 * `armado-horarios`.
 */
@Module({
  imports: [ArmadoHorariosModule],
  exports: [ArmadoHorariosModule],
})
export class HorariosModule {}
