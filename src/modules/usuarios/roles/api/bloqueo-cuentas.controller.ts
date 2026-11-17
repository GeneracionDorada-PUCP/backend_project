import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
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
  BloqueoCuentasService,
  type ResultadoBloquear,
  type ResultadoDesbloquear,
  type VistaBloqueo,
} from '../aplicacion/bloqueo-cuentas.service.js';
import {
  ResultadoBloquearRespuesta,
  ResultadoDesbloquearRespuesta,
  VistaBloqueoRespuesta,
} from './respuestas/bloqueo.respuesta.js';

const PARAMETRO_PERSONA = { name: 'personaId', description: 'Identificador de la persona (UUID)' };

/**
 * @description Bloqueo y desbloqueo de la cuenta de una persona (TR-H18). Solo el Administrador; quien actúa sale
 * siempre de la sesión.
 */
@ApiTags('Usuarios · Bloqueo de cuentas')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'No autenticado o token inválido',
  type: ErrorApiRespuesta,
})
@ApiForbiddenResponse({
  description: 'El rol del usuario no permite esta operación',
  type: ErrorApiRespuesta,
})
@ApiNotFoundResponse({
  description: 'La persona no existe o está eliminada',
  type: ErrorApiRespuesta,
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('usuarios/personas/:personaId/cuenta')
export class BloqueoCuentasController {
  constructor(private readonly bloqueo: BloqueoCuentasService) {}

  @Get('bloqueo')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Consultar qué se puede hacer con la cuenta de una persona',
    description:
      'Indica si tiene cuenta, su estado, la acción que corresponde (bloquear o desbloquear), si está permitida y, si no, el motivo; también si bloquearla dejaría al colegio sin Director. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_PERSONA)
  @ApiOkResponse({ description: 'Situación de la cuenta', type: VistaBloqueoRespuesta })
  situacion(
    @Param('personaId', ParseUUIDPipe) personaId: string,
    @CurrentUser('id') actorCuentaId: string,
  ): Promise<VistaBloqueo> {
    return this.bloqueo.situacion(personaId, actorCuentaId);
  }

  @Post('bloquear')
  @HttpCode(HttpStatus.OK)
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('BLOQUEAR_USUARIO', 'persona')
  @ApiOperation({
    summary: 'Bloquear la cuenta de una persona',
    description:
      'Deja la cuenta bloqueada de forma indefinida: no podrá iniciar sesión y su sesión abierta deja de valer en la siguiente petición. Bloquear al único Director solo lo avisa. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_PERSONA)
  @ApiOkResponse({ description: 'Cuenta bloqueada', type: ResultadoBloquearRespuesta })
  @ApiConflictResponse({
    description: 'La persona no tiene cuenta, está inactiva o la cuenta ya está bloqueada',
    type: ErrorApiRespuesta,
  })
  @ApiUnprocessableEntityResponse({
    description:
      'Es la propia cuenta o el único administrador activo; el cuerpo trae `codigo` BLOQUEO_RECHAZADO y en `detalle` el motivo',
    type: ErrorApiRespuesta,
  })
  bloquear(
    @Param('personaId', ParseUUIDPipe) personaId: string,
    @CurrentUser('id') actorCuentaId: string,
  ): Promise<ResultadoBloquear> {
    return this.bloqueo.bloquear(personaId, actorCuentaId);
  }

  @Post('desbloquear')
  @HttpCode(HttpStatus.OK)
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('DESBLOQUEAR_USUARIO', 'persona')
  @ApiOperation({
    summary: 'Desbloquear la cuenta de una persona',
    description:
      'Devuelve la cuenta a ACTIVA, o a PENDIENTE si nunca cambió ni usó su contraseña temporal, y limpia los intentos fallidos y el bloqueo temporal. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_PERSONA)
  @ApiOkResponse({ description: 'Cuenta desbloqueada', type: ResultadoDesbloquearRespuesta })
  @ApiConflictResponse({
    description: 'La persona no tiene cuenta o la cuenta no está bloqueada',
    type: ErrorApiRespuesta,
  })
  desbloquear(
    @Param('personaId', ParseUUIDPipe) personaId: string,
    @CurrentUser('id') actorCuentaId: string,
  ): Promise<ResultadoDesbloquear> {
    return this.bloqueo.desbloquear(personaId, actorCuentaId);
  }
}
