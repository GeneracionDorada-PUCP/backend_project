import { Module } from '@nestjs/common';
import { ArmadoHorariosModule } from './armado-horarios/armado-horarios.module.js';
import { ConfiguracionHorarioModule } from './configuracion-horario/configuracion-horario.module.js';

/**
 * @description Módulo agregador del dominio de horarios. El armado de horarios por sección vive en
 * `armado-horarios`.
 */
@Module({
  imports: [ArmadoHorariosModule, ConfiguracionHorarioModule],
  exports: [ArmadoHorariosModule, ConfiguracionHorarioModule],
})
export class HorariosModule {}
