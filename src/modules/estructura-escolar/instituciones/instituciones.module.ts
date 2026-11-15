import { Module } from '@nestjs/common';
import { InstitucionPublicaController } from './api/institucion-publica.controller.js';
import { InstitucionesController } from './api/instituciones.controller.js';
import { InstitucionesService } from './aplicacion/instituciones.service.js';
import { NombreInstitucionService } from './aplicacion/nombre-institucion.service.js';

/**
 * @description Módulo de institución educativa que agrupa sus controladores y servicios
 */
@Module({
  controllers: [InstitucionesController, InstitucionPublicaController],
  providers: [InstitucionesService, NombreInstitucionService],
  exports: [InstitucionesService, NombreInstitucionService],
})
export class InstitucionesModule {}
