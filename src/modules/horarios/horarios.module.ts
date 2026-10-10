import { Module } from '@nestjs/common';
import { AsignacionesCursoModule } from './asignaciones-curso/asignaciones-curso.module.js';
import { HorarioModule } from './horario/horario.module.js';
import { AutenticacionModule } from '../autenticacion/autenticacion.module.js';

/**
 * @description Módulo agregador del dominio de horarios
 */
@Module({
  imports: [
    AutenticacionModule,
    HorarioModule,
    AsignacionesCursoModule,
  ],
  exports: [
    HorarioModule,
    AsignacionesCursoModule,
  ],
})
export class HorariosModule {}
