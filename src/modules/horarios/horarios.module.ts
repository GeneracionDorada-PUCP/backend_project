import { Module } from '@nestjs/common';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';
import { HorarioModule } from './horario/horario.module.js';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';

/**
 * @description Módulo agregador del dominio de horarios
 */
@Module({
  imports: [
    AutenticacionModule,
    HorarioModule,
    AsignacionCursoModule,
  ],
  exports: [
    HorarioModule,
    AsignacionCursoModule,
  ],
})
export class HorariosModule {}
