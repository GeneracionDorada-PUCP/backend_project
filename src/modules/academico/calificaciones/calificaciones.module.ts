import { Module } from '@nestjs/common';
import { ExoneracionesModule } from '../exoneraciones/exoneraciones.module.js';
import { CalificacionesController } from './api/calificaciones.controller.js';
import { AvanceCalificacionesService } from './aplicacion/avance-calificaciones.service.js';
import { CalificacionesService } from './aplicacion/calificaciones.service.js';

@Module({
  imports: [ExoneracionesModule],
  controllers: [CalificacionesController],
  providers: [CalificacionesService, AvanceCalificacionesService],
})
export class CalificacionesModule {}
