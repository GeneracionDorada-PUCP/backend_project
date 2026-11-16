import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { ErrorApiRespuesta } from '../../../horarios/armado-horarios/api/respuestas/error-api.respuesta.js';
import {
  ListarAdministrativosService,
  type ListaAdministrativos,
} from '../aplicacion/listar-administrativos.service.js';
import { FiltroAdministrativosDto } from './dto/filtro-administrativos.dto.js';
import { ListaAdministrativosRespuesta } from './respuestas/lista-administrativos.respuesta.js';

/**
 * @description Listado de Director y Administradores (TR-H09). Solo el Administrador lo consulta.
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
@Controller('usuarios/administrativos')
export class AdministrativosController {
  constructor(private readonly listarAdministrativos: ListarAdministrativosService) {}

  @Get()
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Listar Director y Administradores',
    description:
      'Devuelve todas las cuentas con Director o Administrador, con todos sus roles, y el resumen de cuentas activas (no depende del filtro). Rol: Administrador.',
  })
  @ApiOkResponse({ description: 'Cuentas y resumen', type: ListaAdministrativosRespuesta })
  @ApiBadRequestResponse({ description: 'Filtro inválido', type: ErrorApiRespuesta })
  listar(@Query() filtro: FiltroAdministrativosDto): Promise<ListaAdministrativos> {
    return this.listarAdministrativos.listar(filtro);
  }
}
