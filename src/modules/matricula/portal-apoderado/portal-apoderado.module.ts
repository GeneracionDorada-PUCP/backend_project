import { Module } from '@nestjs/common';
import { MatriculasModule } from '../matriculas/matriculas.module.js';
import { PortalApoderadoController } from './api/portal-apoderado.controller.js';
import { EstadoCuentaService } from './aplicacion/estado-cuenta.service.js';
import { PortalApoderadoService } from './aplicacion/portal-apoderado.service.js';
import { ResumenApoderadoService } from './aplicacion/resumen-apoderado.service.js';
import { SolicitudesApoderadoService } from './aplicacion/solicitudes-apoderado.service.js';

/**
 * @description Submódulo del portal del apoderado: matrícula de sus hijos (AD-H05) y estado de
 * cuenta. Exporta el acceso a los cobros que usa el módulo Financiero para el pago (AD-H06).
 */
@Module({
  imports: [MatriculasModule],
  controllers: [PortalApoderadoController],
  providers: [
    PortalApoderadoService,
    SolicitudesApoderadoService,
    EstadoCuentaService,
    ResumenApoderadoService,
  ],
  exports: [PortalApoderadoService, EstadoCuentaService],
})
export class PortalApoderadoModule {}
