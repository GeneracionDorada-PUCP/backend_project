import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../../auditoria/auditoria.module.js';
import { CompartidoModule } from '../compartido/compartido.module.js';
import { JustificacionesController } from './api/justificaciones.controller.js';
import { JustificacionesService } from './aplicacion/justificaciones.service.js';

@Module({
  imports: [CompartidoModule, AuditoriaModule],
  controllers: [JustificacionesController],
  providers: [JustificacionesService],
})
export class JustificacionesModule {}
