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
import type {
  EstudianteDelApoderado,
  ResultadoReemplazoEstudiantes,
} from '../../vinculos/dominio/tipos/vinculos.types.js';
import type { ApoderadoEncontrado } from '../../vinculos/dominio/tipos/vinculos.types.js';
import { ReemplazarEstudiantesDto } from '../../vinculos/api/dto/reemplazar-vinculos.dto.js';
import {
  EstudianteDelApoderadoRespuesta,
  EstudiantesReemplazadosRespuesta,
} from '../../vinculos/api/respuestas/vinculos-edicion.respuesta.js';
import { ApoderadoEncontradoRespuesta } from '../../vinculos/api/respuestas/vinculos-busqueda.respuesta.js';

/**
 * @description Vínculos de un apoderado con sus estudiantes (TR-H09): búsqueda de apoderados para vincular, lista de
 * sus estudiantes y reemplazo del conjunto completo con las reglas de mínimo y de principal. Solo el Administrador.
 * Debe registrarse antes que `ApoderadosController`, cuyo `GET /apoderados/:id` capturaría `buscar`.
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
@Controller('apoderados')
export class ApoderadosVinculosController {
  constructor(
    private readonly buscarVinculos: BuscarVinculosService,
    private readonly vinculos: EditarVinculosService,
  ) {}

  @Get('buscar')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Buscar apoderados vigentes',
    description:
      'Busca por DNI, nombres o apellidos (cada palabra debe aparecer en algún dato). Devuelve hasta 8, con su cantidad de estudiantes; con menos de 2 caracteres devuelve una lista vacía. Rol: Administrador.',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Criterio de búsqueda' })
  @ApiOkResponse({ type: ApoderadoEncontradoRespuesta, isArray: true })
  buscar(@Query('q') q = ''): Promise<ApoderadoEncontrado[]> {
    return this.buscarVinculos.apoderados(q);
  }

  @Get(':apoderadoId/estudiantes')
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

  @Put(':apoderadoId/estudiantes')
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
