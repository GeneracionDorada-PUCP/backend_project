import { Module } from '@nestjs/common';
import { ArmadoHorariosModule } from './armado-horarios/armado-horarios.module.js';
import { ConfiguracionHorarioModule } from './configuracion-horario/configuracion-horario.module.js';
import { MiHorarioModule } from './mi-horario/mi-horario.module.js';

/**
 * @description Módulo agregador del dominio de horarios. El armado de horarios por sección vive en
 * `armado-horarios` y la consulta del docente en `mi-horario`.
 */
@Module({
  imports: [ArmadoHorariosModule, ConfiguracionHorarioModule, MiHorarioModule],
  exports: [ArmadoHorariosModule, ConfiguracionHorarioModule, MiHorarioModule],
})
export class HorariosModule {}
