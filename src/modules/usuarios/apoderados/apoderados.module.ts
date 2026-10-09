import { Module } from '@nestjs/common';
import { ApoderadosController } from './api/apoderados.controller.js';
import { ApoderadosService } from './aplicacion/apoderados.service.js';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';

/**
 * @description Módulo de apoderados que agrupa controlador y servicio del recurso
 */
@Module({
  imports: [AutenticacionModule],
  controllers: [ApoderadosController],
  providers: [ApoderadosService],
  exports: [ApoderadosService],
})
export class ApoderadosModule {}
