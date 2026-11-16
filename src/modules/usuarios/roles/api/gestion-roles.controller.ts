import { Body, Controller, Get, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ErrorApiRespuesta } from '../../../horarios/armado-horarios/api/respuestas/error-api.respuesta.js';
import {
  GestionRolesService,
  type ResultadoFijarRoles,
  type VistaRolesPersona,
} from '../aplicacion/gestion-roles.service.js';
import { FijarRolesDto } from './dto/fijar-roles.dto.js';
import {
  ResultadoFijarRolesRespuesta,
  VistaRolesPersonaRespuesta,
} from './respuestas/vista-roles-persona.respuesta.js';

const PARAMETRO_PERSONA = { name: 'personaId', description: 'Identificador de la persona (UUID)' };

/**
 * @description Gestión de los roles de la cuenta de una persona (TR-H09). Solo el Administrador consulta
 * y cambia roles; quien actúa sale siempre de la sesión.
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
@ApiBadRequestResponse({ description: 'Parámetro o cuerpo inválido', type: ErrorApiRespuesta })
@ApiNotFoundResponse({
  description: 'La persona o alguno de los cursos elegidos no existe, o la persona está eliminada',
  type: ErrorApiRespuesta,
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('usuarios/personas/:personaId/roles')
export class GestionRolesController {
  constructor(private readonly gestionRoles: GestionRolesService) {}

  @Get()
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Consultar los roles de una persona',
    description:
      'Devuelve los roles de la cuenta y la situación de cada uno de los cuatro gestionables (marcado, perfil vigente, editable, motivo y cantidad), más los cursos del perfil de docente dado de baja. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_PERSONA)
  @ApiOkResponse({ description: 'Roles de la persona', type: VistaRolesPersonaRespuesta })
  obtener(
    @Param('personaId', ParseUUIDPipe) personaId: string,
    @CurrentUser('id') actorCuentaId: string,
  ): Promise<VistaRolesPersona> {
    return this.gestionRoles.obtenerEstado(personaId, actorCuentaId);
  }

  @Put()
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('MODIFICAR_ROLES', 'persona')
  @ApiOperation({
    summary: 'Fijar los roles de una persona',
    description:
      'Deja a la cuenta con los roles indicados. Dar Docente o Apoderado crea el perfil (o reactiva el que fue dado de baja) y quitarlo lo da de baja de forma lógica; los cursos del cuerpo solo se usan al crear o reactivar el perfil de docente. Tutor y Estudiante no se gestionan aquí: si la cuenta ya los tiene se conservan. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_PERSONA)
  @ApiOkResponse({
    description: 'Roles tras el cambio y perfiles activados o dados de baja',
    type: ResultadoFijarRolesRespuesta,
  })
  @ApiConflictResponse({
    description:
      'La persona no tiene cuenta de acceso, o el código del docente nuevo lo tomó otro registro a la vez',
    type: ErrorApiRespuesta,
  })
  @ApiUnprocessableEntityResponse({
    description:
      'Una regla impide el cambio; el cuerpo trae `codigo` CAMBIO_ROLES_RECHAZADO y en `detalle` la lista de rol y motivo (con `cantidad` cuando el motivo es un conteo)',
    type: ErrorApiRespuesta,
  })
  fijar(
    @Param('personaId', ParseUUIDPipe) personaId: string,
    @Body() cuerpo: FijarRolesDto,
    @CurrentUser('id') actorCuentaId: string,
  ): Promise<ResultadoFijarRoles> {
    return this.gestionRoles.fijarRoles(
      personaId,
      cuerpo.roles,
      actorCuentaId,
      cuerpo.cursosIds ?? [],
    );
  }
}
