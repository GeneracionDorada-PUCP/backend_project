import { Module } from '@nestjs/common';
import { InstitucionController } from './api/institucion.controller.js';
import { InstitucionService } from './aplicacion/institucion.service.js';

/**
 * @description Módulo de institución educativa que agrupa su controlador y servicio
 */
@Module({
  controllers: [InstitucionController],
  providers: [InstitucionService],
  exports: [InstitucionService],
})
export class InstitucionModule {}
