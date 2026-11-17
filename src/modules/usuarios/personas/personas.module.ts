import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../../auditoria/auditoria.module.js';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';
import { VinculosModule } from '../vinculos/vinculos.module.js';
import { BloqueoCuentasController } from './api/bloqueo-cuentas.controller.js';
import { GestionRolesController } from './api/gestion-roles.controller.js';
import { PersonasController } from './api/personas.controller.js';
import { PersonasDatosController } from './api/personas-datos.controller.js';
import { RegistrarPersonaController } from './api/registrar-persona.controller.js';
import { ActualizarPersonaService } from './aplicacion/actualizar-persona.service.js';
import { BloqueoCuentasService } from './aplicacion/bloqueo-cuentas.service.js';
import { GestionRolesService } from './aplicacion/gestion-roles.service.js';
import { PersonasService } from './aplicacion/personas.service.js';
import { RegistrarPersonaService } from './aplicacion/registrar-persona.service.js';
import { RepositorioAdministrativos } from './dominio/puertos/repositorio-administrativos.js';
import { RepositorioBloqueo } from './dominio/puertos/repositorio-bloqueo.js';
import { RepositorioDirectorioPersonas } from './dominio/puertos/repositorio-directorio-personas.js';
import { RepositorioPerfilUsuario } from './dominio/puertos/repositorio-perfil-usuario.js';
import { RepositorioPersonas } from './dominio/puertos/repositorio-personas.js';
import { RepositorioRoles } from './dominio/puertos/repositorio-roles.js';
import { RepositorioBloqueoPrisma } from './infraestructura/repositorio-bloqueo.prisma.js';
import { RepositorioDirectorioPersonasPrisma } from './infraestructura/repositorio-directorio-personas.prisma.js';
import { RepositorioPerfilUsuarioPrisma } from './infraestructura/repositorio-perfil-usuario.prisma.js';
import { RepositorioRolesPrisma } from './infraestructura/repositorio-roles.prisma.js';

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Submódulo del recurso personas: su perfil propio y el directorio, el alta de personas con su cuenta,
 * roles y perfiles, la edición de sus datos, la gestión de sus roles (TR-H09) y el bloqueo y desbloqueo de su
 * cuenta (TR-H18). Importa Auditoría para registrar cada cambio, Autenticación para generar las credenciales de
 * la persona nueva y Vínculos para las personas que nacen como apoderados.
 *
 * El orden de los controladores importa: `PersonasController` declara `PATCH /personas/mi-perfil` y debe
 * registrarse antes que `PersonasDatosController`, cuyo `PATCH /personas/:personaId` lo capturaría.
 */
@Module({
  imports: [AuditoriaModule, AutenticacionModule, VinculosModule],
  controllers: [
    PersonasController,
    RegistrarPersonaController,
    PersonasDatosController,
    GestionRolesController,
    BloqueoCuentasController,
  ],
  providers: [
    PersonasService,
    GestionRolesService,
    BloqueoCuentasService,
    RegistrarPersonaService,
    ActualizarPersonaService,
    // Una sola implementación sirve a los tres puertos que se separaron de ella
    RepositorioRolesPrisma,
    { provide: RepositorioRoles, useExisting: RepositorioRolesPrisma },
    { provide: RepositorioPersonas, useExisting: RepositorioRolesPrisma },
    { provide: RepositorioAdministrativos, useExisting: RepositorioRolesPrisma },
    { provide: RepositorioBloqueo, useClass: RepositorioBloqueoPrisma },
    { provide: RepositorioDirectorioPersonas, useClass: RepositorioDirectorioPersonasPrisma },
    { provide: RepositorioPerfilUsuario, useClass: RepositorioPerfilUsuarioPrisma },
  ],
  exports: [PersonasService, GestionRolesService, RepositorioRoles, RepositorioAdministrativos],
})
export class PersonasModule {}
