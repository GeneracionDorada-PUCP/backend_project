import { Module } from '@nestjs/common';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';
import { VinculosModule } from '../vinculos/vinculos.module.js';
import { RegistrarEstudianteController } from './api/registrar-estudiante.controller.js';
import { VinculosBusquedaController } from './api/vinculos-busqueda.controller.js';
import { VinculosEdicionController } from './api/vinculos-edicion.controller.js';
import { RegistrarEstudianteService } from './aplicacion/registrar-estudiante.service.js';

/**
 * @description Resto del antiguo submódulo de roles, en extinción: el alta de estudiantes con sus apoderados y las
 * rutas de vínculos pasarán a `estudiantes` y `apoderados`.
 */
@Module({
  imports: [AutenticacionModule, VinculosModule],
  controllers: [
    RegistrarEstudianteController,
    VinculosBusquedaController,
    VinculosEdicionController,
  ],
  providers: [RegistrarEstudianteService],
})
export class RolesModule {}
