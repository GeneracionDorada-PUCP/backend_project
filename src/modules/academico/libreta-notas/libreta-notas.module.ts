import { Module } from '@nestjs/common';
import { LibretaNotasController } from './api/libreta-notas.controller.js';
import { LibretaNotasService } from './aplicacion/libreta-notas.service.js';

@Module({ controllers: [LibretaNotasController], providers: [LibretaNotasService] })
export class LibretaNotasModule {}
