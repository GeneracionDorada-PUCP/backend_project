import { Module } from '@nestjs/common';
import { HorarioController } from './api/horario.controller.js';
import { HorarioService } from './aplicacion/horario.service.js';

/**
 * @description Módulo de horario que gestiona la programación horaria de las secciones
 */
@Module({
  controllers: [HorarioController],
  providers: [HorarioService],
  exports: [HorarioService],
})
export class HorarioModule {}
