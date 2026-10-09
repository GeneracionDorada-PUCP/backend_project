import { Module } from '@nestjs/common';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';
import { HorarioModule } from './horario/horario.module.js';

/**
 * @description Módulo agregador del dominio de horarios
 */
@Module({
  imports: [
    HorarioModule,
    AsignacionCursoModule,
  ],
  exports: [
    HorarioModule,
    AsignacionCursoModule,
  ],
})
export class HorariosModule {}
