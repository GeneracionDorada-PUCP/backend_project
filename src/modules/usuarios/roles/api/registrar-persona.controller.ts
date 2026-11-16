import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ErrorApiRespuesta } from '../../../horarios/armado-horarios/api/respuestas/error-api.respuesta.js';
import {
  RegistrarPersonaService,
  type PersonaRegistrada,
} from '../aplicacion/registrar-persona.service.js';
import { RegistrarPersonaDto } from './dto/registrar-persona.dto.js';
import { PersonaRegistradaRespuesta } from './respuestas/persona-registrada.respuesta.js';

/**
 * @description Alta unificada de una persona con su cuenta, roles y perfiles (TR-H09). Va en su propio
 * controlador porque su ruta (`usuarios/personas`) no cuelga de la de gestión de roles de una persona
 * (`usuarios/personas/:personaId/roles`). Solo el Administrador registra; quien actúa sale siempre de la sesión.
 */
@ApiTags('Usuarios · Roles')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'No autenticado o token inválido',
  type: ErrorApiRespuesta,
})
@ApiForbiddenResponse({
  description: 'El rol del usuario no permite esta operación',
  type: ErrorApiRespuesta,
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('usuarios/personas')
export class RegistrarPersonaController {
  constructor(private readonly registrarPersona: RegistrarPersonaService) {}

  @Post()
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('REGISTRAR_PERSONA', 'persona', {
    entidadId: (_, respuesta) => (respuesta as { personaId?: string }).personaId,
  })
  @ApiOperation({
    summary: 'Registrar persona',
    description:
      'Crea la persona y su cuenta (estado PENDIENTE) con de uno a cuatro roles entre Director, Administrador, Docente y Apoderado, crea los perfiles de docente y apoderado que correspondan (con los cursos elegidos) y envía las credenciales temporales al correo de acceso. Si la persona ya existe (mismo DNI) se rechaza con 409: sus roles se gestionan desde su ficha. Rol: Administrador.',
  })
  @ApiCreatedResponse({
    description: 'Persona, cuenta y perfiles creados',
    type: PersonaRegistradaRespuesta,
  })
  @ApiBadRequestResponse({
    description:
      'Cuerpo inválido, o cursosIds sin el rol Docente, o algún curso en un área no vigente',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({
    description: 'Alguno de los cursos elegidos no existe',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description: 'Ya existe una persona con ese DNI o una cuenta con ese correo de acceso',
    type: ErrorApiRespuesta,
  })
  registrar(
    @Body() cuerpo: RegistrarPersonaDto,
    @CurrentUser('id') actorCuentaId: string,
  ): Promise<PersonaRegistrada> {
    return this.registrarPersona.registrar(cuerpo, actorCuentaId);
  }
}
