import { Module } from '@nestjs/common';
import { AniosEscolaresController } from './api/anios-escolares.controller.js';
import { AniosEscolaresService } from './aplicacion/anios-escolares.service.js';
import { AniosEscolaresDirectorController } from './api/anios-escolares-director.controller.js';
import { AniosEscolaresDirectorService } from './aplicacion/anios-escolares-director.service.js';

/**
 * @description Módulo de año escolar que agrupa su controlador y servicio.
 * Incluye el controlador/servicio del Director para la gestión completa
 * con configuración financiera incrustada.
 */
@Module({
  controllers: [AniosEscolaresController, AniosEscolaresDirectorController],
  providers: [AniosEscolaresService, AniosEscolaresDirectorService],
  exports: [AniosEscolaresService, AniosEscolaresDirectorService],
})
export class AniosEscolaresModule {}
