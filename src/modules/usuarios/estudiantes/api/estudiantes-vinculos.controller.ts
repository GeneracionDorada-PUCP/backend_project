import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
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
import { BuscarVinculosService } from '../../vinculos/aplicacion/buscar-vinculos.service.js';
import { EditarVinculosService } from '../../vinculos/aplicacion/editar-vinculos.service.js';
import type { ApoderadoDelEstudiante } from '../../vinculos/dominio/tipos/vinculos.types.js';
import type { EstudianteEncontrado } from '../../vinculos/dominio/tipos/vinculos.types.js';
import { ReemplazarApoderadosDto } from '../../vinculos/api/dto/reemplazar-vinculos.dto.js';
import { type ApoderadosReemplazados } from '../../vinculos/aplicacion/editar-vinculos.service.js';
import {
  ApoderadoDelEstudianteRespuesta,
  ApoderadosReemplazadosRespuesta,
} from '../../vinculos/api/respuestas/vinculos-edicion.respuesta.js';
import { EstudianteEncontradoRespuesta } from '../../vinculos/api/respuestas/vinculos-busqueda.respuesta.js';

/**
 * @description Vínculos de un estudiante con sus apoderados (TR-H09): búsqueda de estudiantes para vincular, lista de
 * sus apoderados y reemplazo del conjunto completo con las reglas de mínimo y de principal. Solo el Administrador.
 * Debe registrarse antes que `EstudiantesController`, cuyo `GET /estudiantes/:id` capturaría `buscar`.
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
@Controller('estudiantes')
export class EstudiantesVinculosController {
  constructor(
    private readonly buscarVinculos: BuscarVinculosService,
    private readonly vinculos: EditarVinculosService,
  ) {}

  @Get('buscar')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Buscar estudiantes vigentes',
    description:
      'Busca por DNI, nombres o apellidos. Devuelve hasta 8, con su grado actual y su apoderado principal; con menos de 2 caracteres devuelve una lista vacía. Rol: Administrador.',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Criterio de búsqueda' })
  @ApiOkResponse({ type: EstudianteEncontradoRespuesta, isArray: true })
  buscar(@Query('q') q = ''): Promise<EstudianteEncontrado[]> {
    return this.buscarVinculos.estudiantes(q);
  }

  @Get(':estudianteId/apoderados')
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

  @Put(':estudianteId/apoderados')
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
}
