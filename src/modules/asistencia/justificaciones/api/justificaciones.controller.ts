import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { JustificacionesService } from '../aplicacion/justificaciones.service.js';
import type { MotivoJustificacion } from '../dominio/justificaciones.types.js';
import { GuardarJustificacionDto } from './dto/guardar-justificacion.dto.js';

@ApiTags('Asistencia · Tutor')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
@ApiForbiddenResponse({ description: 'Solo disponible para Tutor' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.TUTOR)
@Controller('asistencia/mi-seccion/justificaciones')
export class JustificacionesController {
  constructor(private readonly justificaciones: JustificacionesService) {}

  @Get()
  @ApiOkResponse({ description: 'Incidencias de asistencia de la sección del tutor' })
  listar(@CurrentUser('id') cuentaId: string) {
    return this.justificaciones.listar(cuentaId);
  }

  @Post(':registroId')
  @ApiCreatedResponse({ description: 'Justificación registrada' })
  crear(
    @CurrentUser('id') cuentaId: string,
    @Param('registroId', ParseUUIDPipe) registroId: string,
    @Body() dto: GuardarJustificacionDto,
  ) {
    return this.justificaciones.crear(cuentaId, registroId, dto.motivo as MotivoJustificacion);
  }

  @Patch(':id')
  @ApiOkResponse({ description: 'Justificación modificada y cambio registrado en auditoría' })
  editar(
    @CurrentUser('id') cuentaId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GuardarJustificacionDto,
  ) {
    return this.justificaciones.editar(cuentaId, id, dto.motivo as MotivoJustificacion);
  }
}
