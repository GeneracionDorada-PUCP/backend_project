import { Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import {
  FinalizacionAsignacionPeriodoService,
  type EstadoAsignacionPeriodoRespuesta,
  type VerificacionFinalizacionRespuesta,
} from '../aplicacion/finalizacion-asignacion-periodo.service.js';

@ApiTags('finalizacion-asignacion-periodo')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DOCENTE)
@Controller('asignaciones-curso')
export class FinalizacionAsignacionPeriodoController {
  constructor(private readonly service: FinalizacionAsignacionPeriodoService) {}

  @Get(':asignacionCursoId/periodos/:periodoAcademicoId/estado')
  @ApiOperation({ summary: 'Consultar el estado de una asignación en un periodo' })
  @ApiParam({ name: 'asignacionCursoId', description: 'ID de la asignación de curso' })
  @ApiParam({ name: 'periodoAcademicoId', description: 'ID del periodo académico' })
  consultar(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<EstadoAsignacionPeriodoRespuesta> {
    return this.service.consultar(asignacionCursoId, periodoAcademicoId, usuario.id);
  }

  @Get(':asignacionCursoId/periodos/:periodoAcademicoId/validacion-finalizacion')
  @ApiOperation({ summary: 'Verificar si una asignación puede finalizarse y qué falta' })
  @ApiParam({ name: 'asignacionCursoId', description: 'ID de la asignación de curso' })
  @ApiParam({ name: 'periodoAcademicoId', description: 'ID del periodo académico' })
  verificar(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<VerificacionFinalizacionRespuesta> {
    return this.service.verificar(asignacionCursoId, periodoAcademicoId, usuario.id);
  }

  @Post(':asignacionCursoId/periodos/:periodoAcademicoId/finalizar')
  @ApiOperation({ summary: 'Finalizar una asignación en un periodo académico abierto' })
  @ApiParam({ name: 'asignacionCursoId', description: 'ID de la asignación de curso' })
  @ApiParam({ name: 'periodoAcademicoId', description: 'ID del periodo académico' })
  finalizar(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<EstadoAsignacionPeriodoRespuesta> {
    return this.service.finalizar(asignacionCursoId, periodoAcademicoId, usuario.id);
  }

  @Post(':asignacionCursoId/periodos/:periodoAcademicoId/competencias/:competenciaId/no-trabajada')
  @ApiOperation({ summary: 'Marcar una competencia como no trabajada en el periodo' })
  marcarNoTrabajada(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
    @Param('competenciaId', ParseUUIDPipe) competenciaId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.service.marcarNoTrabajada(
      asignacionCursoId,
      periodoAcademicoId,
      competenciaId,
      usuario.id,
    );
  }
}
