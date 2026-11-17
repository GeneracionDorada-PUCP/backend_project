import { Module } from '@nestjs/common';
import { RolesModule } from '../roles/roles.module.js';
import { AdministrativosController } from './api/administrativos.controller.js';
import { ListarAdministrativosService } from './aplicacion/listar-administrativos.service.js';

/**
 * @description Submódulo de administrativos: la lista de Director y Administradores con sus roles (TR-H09). Lee las
 * cuentas a través del puerto de personas y cuentas que expone `RolesModule`.
 */
@Module({
  imports: [RolesModule],
  controllers: [AdministrativosController],
  providers: [ListarAdministrativosService],
})
export class AdministrativosModule {}
