import { Module } from '@nestjs/common';
import { PersonasController } from './api/personas.controller.js';
import { PersonasService } from './aplicacion/personas.service.js';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Modulo encargado de registrar el controlador y servicio del recurso personas
 */
@Module({
  imports: [AutenticacionModule],
  controllers: [PersonasController],
  providers: [PersonasService],
  exports: [PersonasService],
})
export class PersonasModule {}
