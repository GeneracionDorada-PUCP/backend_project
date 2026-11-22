import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import {
  CurrentUser,
  type UsuarioAutenticado,
} from '../../../../common/decorators/current-user.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import {
  CalificacionesService,
  type CalificacionEntregableResumen,
  type DetalleCalificacionesRespuesta,
  type GuardarCalificacionesRespuesta,
} from '../aplicacion/calificaciones.service.js';
import {
  AvanceCalificacionesService,
  type HojaCursoNotas,
  type ResumenCursoNotas,
} from '../aplicacion/avance-calificaciones.service.js';
import { GuardarCalificacionesDto } from './dto/guardar-calificaciones.dto.js';
import { ResumenCursosQueryDto } from './dto/resumen-cursos-query.dto.js';

/**
 * @fileoverview Controlador REST para la consulta y registro de calificaciones de entregables.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 02/10/2026
 * @description Expone los endpoints para listar entregables asignados, obtener estudiantes
 * y guardar notas.
 */
@ApiTags('calificaciones')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DOCENTE, Rol.TUTOR)
@Controller('calificaciones')
export class CalificacionesController {
  constructor(
    private readonly service: CalificacionesService,
    private readonly avance: AvanceCalificacionesService,
  ) {}

  @Get('docente/resumen-cursos')
  @ApiOperation({ summary: 'Resumir el avance de notas de los cursos del docente por bimestre' })
  resumirCursos(
    @Query() query: ResumenCursosQueryDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ResumenCursoNotas[]> {
    return this.avance.resumirCursos(usuario.id, query.anioEscolarId, query.periodoAcademicoId);
  }

  @Get('docente/cursos/:asignacionCursoId/periodos/:periodoAcademicoId/hojas')
  @ApiOperation({ summary: 'Listar las hojas de un curso y bimestre con su avance de notas' })
  listarHojas(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<HojaCursoNotas[]> {
    return this.avance.listarHojas(usuario.id, asignacionCursoId, periodoAcademicoId);
  }

  @Get('docente/entregables')
  @ApiOperation({ summary: 'Listar entregables hoja asignados al docente' })
  async listar(
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<CalificacionEntregableResumen[]> {
    return this.service.listar(usuario.id);
  }

  @Get('entregable/:id')
  @ApiOperation({ summary: 'Obtener estudiantes y resultados de un entregable hoja' })
  async obtener(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<DetalleCalificacionesRespuesta> {
    return this.service.obtener(id, usuario.id);
  }

  @Put('entregable/:id')
  @Roles(Rol.DOCENTE)
  @ApiOperation({ summary: 'Registrar o modificar resultados de una sección' })
  async guardar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GuardarCalificacionesDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<GuardarCalificacionesRespuesta> {
    return this.service.guardar(id, usuario.id, dto);
  }
}
