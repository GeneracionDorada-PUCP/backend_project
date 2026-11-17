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
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ErrorApiRespuesta } from '../../../../common/filtros/error-api.respuesta.js';
import {
  EditarVinculosService,
  type ApoderadosReemplazados,
} from '../../vinculos/aplicacion/editar-vinculos.service.js';
import type {
  ApoderadoDelEstudiante,
  EstudianteDelApoderado,
  ResultadoReemplazoEstudiantes,
} from '../../vinculos/dominio/tipos/vinculos.types.js';
import {
  ReemplazarApoderadosDto,
  ReemplazarEstudiantesDto,
} from '../../vinculos/api/dto/reemplazar-vinculos.dto.js';
import {
  ApoderadoDelEstudianteRespuesta,
  ApoderadosReemplazadosRespuesta,
  EstudianteDelApoderadoRespuesta,
  EstudiantesReemplazadosRespuesta,
} from '../../vinculos/api/respuestas/vinculos-edicion.respuesta.js';

/**
 * @description Edición de los vínculos entre estudiantes y apoderados desde «Editar persona» (TR-H09): lista
 * los guardados y reemplaza el conjunto completo con las reglas de mínimo y de principal. Solo el Administrador.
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
@Controller('usuarios')
export class VinculosEdicionController {
  constructor(private readonly vinculos: EditarVinculosService) {}

  @Get('estudiantes/:estudianteId/apoderados')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Apoderados de un estudiante',
    description:
      'Lista los apoderados vigentes del estudiante, el principal primero, con su parentesco y a cuántos estudiantes tiene a cargo cada uno. Rol: Administrador.',
  })
  @ApiParam({ name: 'estudianteId', description: 'Identificador del estudiante (UUID)' })
  @ApiOkResponse({ type: ApoderadoDelEstudianteRespuesta, isArray: true })
  @ApiNotFoundResponse({ description: 'El estudiante no existe', type: ErrorApiRespuesta })
  apoderadosDeEstudiante(
    @Param('estudianteId', ParseUUIDPipe) estudianteId: string,
  ): Promise<ApoderadoDelEstudiante[]> {
    return this.vinculos.apoderadosDeEstudiante(estudianteId);
  }

  @Put('estudiantes/:estudianteId/apoderados')
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('MODIFICAR_VINCULOS', 'estudiante')
  @ApiOperation({
    summary: 'Reemplazar los apoderados de un estudiante',
    description:
      'Recibe el conjunto final de apoderados (existentes por id o nuevos), cada uno con su parentesco y un solo principal. Un estudiante conserva al menos un apoderado, y no se quita a uno que se quedaría sin estudiantes a cargo. Se escribe en una sola transacción; cada apoderado nuevo recibe su cuenta con contraseña temporal después, y si falla viene en cuentasPendientes. Rol: Administrador.',
  })
  @ApiParam({ name: 'estudianteId', description: 'Identificador del estudiante (UUID)' })
  @ApiOkResponse({ type: ApoderadosReemplazadosRespuesta })
  @ApiBadRequestResponse({
    description: 'Cuerpo inválido, sin apoderados, sin un único principal o con repetidos',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({ description: 'El estudiante no existe', type: ErrorApiRespuesta })
  @ApiConflictResponse({
    description: 'Un DNI o un correo de acceso ya están en uso',
    type: ErrorApiRespuesta,
  })
  @ApiUnprocessableEntityResponse({
    description:
      'Un apoderado no existe o quitarlo lo dejaría sin estudiantes a cargo; no se escribe nada',
    type: ErrorApiRespuesta,
  })
  reemplazarApoderados(
    @Param('estudianteId', ParseUUIDPipe) estudianteId: string,
    @Body() cuerpo: ReemplazarApoderadosDto,
  ): Promise<ApoderadosReemplazados> {
    return this.vinculos.reemplazarApoderadosDeEstudiante(estudianteId, cuerpo.apoderados);
  }

  @Get('apoderados/:apoderadoId/estudiantes')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Estudiantes de un apoderado',
    description:
      'Lista los estudiantes vigentes a cargo del apoderado, con su parentesco, si es el principal, el grado actual y cuántos otros apoderados tiene cada uno. Rol: Administrador.',
  })
  @ApiParam({ name: 'apoderadoId', description: 'Identificador del apoderado (UUID)' })
  @ApiOkResponse({ type: EstudianteDelApoderadoRespuesta, isArray: true })
  @ApiNotFoundResponse({ description: 'El apoderado no existe', type: ErrorApiRespuesta })
  estudiantesDeApoderado(
    @Param('apoderadoId', ParseUUIDPipe) apoderadoId: string,
  ): Promise<EstudianteDelApoderado[]> {
    return this.vinculos.estudiantesDeApoderado(apoderadoId);
  }

  @Put('apoderados/:apoderadoId/estudiantes')
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('MODIFICAR_VINCULOS', 'apoderado')
  @ApiOperation({
    summary: 'Reemplazar los estudiantes de un apoderado',
    description:
      'Recibe el conjunto final de estudiantes (existentes por id o nuevos), cada uno con su parentesco. Un apoderado que ya tenía estudiantes conserva al menos uno; no se quita a un estudiante del que es el único apoderado ni aquel donde es el principal y hay otros apoderados. Marcar a este apoderado como principal de un estudiante baja al principal anterior. Se escribe en una sola transacción. Rol: Administrador.',
  })
  @ApiParam({ name: 'apoderadoId', description: 'Identificador del apoderado (UUID)' })
  @ApiOkResponse({ type: EstudiantesReemplazadosRespuesta })
  @ApiBadRequestResponse({
    description: 'Cuerpo inválido o con estudiantes repetidos',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({ description: 'El apoderado no existe', type: ErrorApiRespuesta })
  @ApiConflictResponse({
    description: 'El DNI o el correo de un estudiante nuevo ya están en uso',
    type: ErrorApiRespuesta,
  })
  @ApiUnprocessableEntityResponse({
    description:
      'Incumple los mínimos o el principal, o un estudiante no existe; no se escribe nada',
    type: ErrorApiRespuesta,
  })
  reemplazarEstudiantes(
    @Param('apoderadoId', ParseUUIDPipe) apoderadoId: string,
    @Body() cuerpo: ReemplazarEstudiantesDto,
  ): Promise<ResultadoReemplazoEstudiantes> {
    return this.vinculos.reemplazarEstudiantesDeApoderado(apoderadoId, cuerpo.estudiantes);
  }
}
