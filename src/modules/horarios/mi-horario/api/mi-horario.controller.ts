import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { ErrorApiRespuesta } from '../../armado-horarios/api/respuestas/error-api.respuesta.js';
import { MiHorarioService } from '../aplicacion/mi-horario.service.js';
import type { VistaMiHorario } from '../aplicacion/vista-mi-horario.types.js';
import { FiltroMiHorarioDto } from './dto/filtro-mi-horario.dto.js';
import { VistaMiHorarioRespuesta } from './respuestas/vista-mi-horario.respuesta.js';

/**
 * @description Consulta del horario aprobado del docente con sesión (OP-H13). Es de solo lectura y el
 * docente sale siempre de la cuenta de la sesión: no existe forma de pedir el horario de otro.
 */
@ApiTags('Horarios · Mi horario')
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
@Controller('horarios/mi-horario')
export class MiHorarioController {
  constructor(private readonly miHorario: MiHorarioService) {}

  @Get()
  @Roles(Rol.DOCENTE)
  @ApiOperation({
    summary: 'Consultar mi horario de clases aprobado',
    description:
      'Devuelve la semana del docente con sesión, solo con horarios aprobados. Sin `anioEscolarId` elige el año activo. Rol: Docente.',
  })
  @ApiOkResponse({ description: 'Semana del docente', type: VistaMiHorarioRespuesta })
  @ApiBadRequestResponse({
    description: 'El año no es un UUID válido',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({
    description: 'La cuenta no tiene registro de docente',
    type: ErrorApiRespuesta,
  })
  obtener(
    @CurrentUser('id') cuentaId: string,
    @Query() filtro: FiltroMiHorarioDto,
  ): Promise<VistaMiHorario> {
    return this.miHorario.obtener(cuentaId, filtro.anioEscolarId);
  }
}
