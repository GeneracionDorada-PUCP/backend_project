import { Module } from '@nestjs/common';
import { InstitucionesController } from './api/instituciones.controller.js';
import { InstitucionesService } from './aplicacion/instituciones.service.js';

/**
 * @description Módulo de institución educativa que agrupa su controlador y servicio
 */
@Module({
  controllers: [InstitucionesController],
  providers: [InstitucionesService],
  exports: [InstitucionesService],
})
export class InstitucionesModule {}
