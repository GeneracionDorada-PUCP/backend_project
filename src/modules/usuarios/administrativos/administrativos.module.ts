import { Module } from '@nestjs/common';
import { PersonasModule } from '../personas/personas.module.js';
import { AdministrativosController } from './api/administrativos.controller.js';
import { ListarAdministrativosService } from './aplicacion/listar-administrativos.service.js';

/**
 * @description Submódulo de administrativos: la lista de Director y Administradores con sus roles (TR-H09). Lee las
 * cuentas a través del puerto `RepositorioAdministrativos` que expone `PersonasModule`.
 */
@Module({
  imports: [PersonasModule],
  controllers: [AdministrativosController],
  providers: [ListarAdministrativosService],
})
export class AdministrativosModule {}
