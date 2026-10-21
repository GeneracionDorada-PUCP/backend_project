import { Module } from '@nestjs/common';
import { CalificacionesController } from './api/calificaciones.controller.js';
import { CalificacionesService } from './aplicacion/calificaciones.service.js';

@Module({ controllers: [CalificacionesController], providers: [CalificacionesService] })
export class CalificacionesModule {}
