import { Module } from '@nestjs/common';
import { DocentesController } from './api/docentes.controller.js';
import { DocentesService } from './aplicacion/docentes.service.js';
import { LoggerService } from '../../../common/logger/logger.service.js';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';

@Module({
  imports: [AutenticacionModule],
  controllers: [DocentesController],
  providers: [DocentesService, LoggerService],
  exports: [DocentesService],
})
export class DocentesModule {}
