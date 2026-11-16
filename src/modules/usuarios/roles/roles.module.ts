import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../../auditoria/auditoria.module.js';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';
import { AdministrativosController } from './api/administrativos.controller.js';
import { GestionRolesController } from './api/gestion-roles.controller.js';
import { PersonasDatosController } from './api/personas-datos.controller.js';
import { RegistrarEstudianteController } from './api/registrar-estudiante.controller.js';
import { RegistrarPersonaController } from './api/registrar-persona.controller.js';
import { VinculosBusquedaController } from './api/vinculos-busqueda.controller.js';
import { VinculosEdicionController } from './api/vinculos-edicion.controller.js';
import { ActualizarPersonaService } from './aplicacion/actualizar-persona.service.js';
import { BuscarVinculosService } from './aplicacion/buscar-vinculos.service.js';
import { EditarVinculosService } from './aplicacion/editar-vinculos.service.js';
import { GestionRolesService } from './aplicacion/gestion-roles.service.js';
import { ListarAdministrativosService } from './aplicacion/listar-administrativos.service.js';
import { RegistrarEstudianteService } from './aplicacion/registrar-estudiante.service.js';
import { RegistrarPersonaService } from './aplicacion/registrar-persona.service.js';
import { RepositorioRoles } from './dominio/puertos/repositorio-roles.js';
import { RepositorioVinculos } from './dominio/puertos/repositorio-vinculos.js';
import { RepositorioRolesPrisma } from './infraestructura/repositorio-roles.prisma.js';
import { RepositorioVinculosPrisma } from './infraestructura/repositorio-vinculos.prisma.js';

/**
 * @description Submódulo de gestión de roles (TR-H09): consulta y cambio de los roles de una cuenta, alta de personas y
 * edición de los datos de las personas sin perfil, alta de estudiantes con sus apoderados y búsqueda de vínculos.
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
    RegistrarEstudianteController,
    VinculosBusquedaController,
    VinculosEdicionController,
  ],
  providers: [
    GestionRolesService,
    ListarAdministrativosService,
    RegistrarPersonaService,
    ActualizarPersonaService,
    RegistrarEstudianteService,
    BuscarVinculosService,
    EditarVinculosService,
    { provide: RepositorioRoles, useClass: RepositorioRolesPrisma },
    { provide: RepositorioVinculos, useClass: RepositorioVinculosPrisma },
  ],
  exports: [GestionRolesService],
})
export class RolesModule {}
