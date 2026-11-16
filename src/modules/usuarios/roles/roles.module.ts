import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../../auditoria/auditoria.module.js';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';
import { AdministrativosController } from './api/administrativos.controller.js';
import { GestionRolesController } from './api/gestion-roles.controller.js';
import { PersonasDatosController } from './api/personas-datos.controller.js';
import { RegistrarPersonaController } from './api/registrar-persona.controller.js';
import { ActualizarPersonaService } from './aplicacion/actualizar-persona.service.js';
import { GestionRolesService } from './aplicacion/gestion-roles.service.js';
import { ListarAdministrativosService } from './aplicacion/listar-administrativos.service.js';
import { RegistrarPersonaService } from './aplicacion/registrar-persona.service.js';
import { RepositorioRoles } from './dominio/puertos/repositorio-roles.js';
import { RepositorioRolesPrisma } from './infraestructura/repositorio-roles.prisma.js';

/**
 * @description Submódulo de gestión de roles (TR-H09): consulta y cambio de los roles de una cuenta, alta de personas y
 * edición de los datos de las personas sin perfil.
 * Importa Auditoría para registrar cada cambio y Autenticación para generar las credenciales de la
 * persona nueva.
 */
@Module({
  imports: [AuditoriaModule, AutenticacionModule],
  controllers: [
    GestionRolesController,
    AdministrativosController,
    RegistrarPersonaController,
    PersonasDatosController,
  ],
  providers: [
    GestionRolesService,
    ListarAdministrativosService,
    RegistrarPersonaService,
    ActualizarPersonaService,
    { provide: RepositorioRoles, useClass: RepositorioRolesPrisma },
  ],
  exports: [GestionRolesService],
})
export class RolesModule {}
