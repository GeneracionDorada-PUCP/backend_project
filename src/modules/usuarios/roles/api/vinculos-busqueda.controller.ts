import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { ErrorApiRespuesta } from '../../../../common/filtros/error-api.respuesta.js';
import { BuscarVinculosService } from '../../vinculos/aplicacion/buscar-vinculos.service.js';
import type { ApoderadoEncontrado, EstudianteEncontrado } from '../../vinculos/dominio/tipos/vinculos.types.js';
import {
  ApoderadoEncontradoRespuesta,
  EstudianteEncontradoRespuesta,
} from '../../vinculos/api/respuestas/vinculos-busqueda.respuesta.js';

/**
 * @description Búsquedas para elegir un apoderado o un estudiante existente al crear vínculos desde
 * «Registrar persona» (TR-H09). Solo el Administrador; con menos de 2 caracteres responden vacío.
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
export class VinculosBusquedaController {
  constructor(private readonly buscar: BuscarVinculosService) {}

  @Get('apoderados/buscar')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Buscar apoderados vigentes',
    description:
      'Busca por DNI, nombres o apellidos (cada palabra debe aparecer en algún dato). Devuelve hasta 8, con su cantidad de estudiantes; con menos de 2 caracteres devuelve una lista vacía. Rol: Administrador.',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Criterio de búsqueda' })
  @ApiOkResponse({ type: ApoderadoEncontradoRespuesta, isArray: true })
  apoderados(@Query('q') q = ''): Promise<ApoderadoEncontrado[]> {
    return this.buscar.apoderados(q);
  }

  @Get('estudiantes/buscar')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Buscar estudiantes vigentes',
    description:
      'Busca por DNI, nombres o apellidos. Devuelve hasta 8, con su grado actual y su apoderado principal; con menos de 2 caracteres devuelve una lista vacía. Rol: Administrador.',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Criterio de búsqueda' })
  @ApiOkResponse({ type: EstudianteEncontradoRespuesta, isArray: true })
  estudiantes(@Query('q') q = ''): Promise<EstudianteEncontrado[]> {
    return this.buscar.estudiantes(q);
  }
}
