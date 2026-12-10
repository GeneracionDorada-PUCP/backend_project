import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type UsuarioAutenticado,
} from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { ConsolidacionNotasQueryDto } from './dto/consolidacion-notas-query.dto.js';
import { GuardarConsolidacionDto } from './dto/guardar-consolidacion.dto.js';
import {
  ConsolidacionNotasService,
  type ConsolidacionNotasRespuesta,
} from '../aplicacion/consolidacion-notas.service.js';

@ApiTags('consolidacion-notas')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DOCENTE)
@Controller('consolidaciones-notas')
export class ConsolidacionNotasController {
  constructor(private readonly service: ConsolidacionNotasService) {}

  @Get('preview')
  @ApiOperation({ summary: 'Calcular una vista previa de consolidación por competencia' })
  preview(
    @Query() query: ConsolidacionNotasQueryDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ConsolidacionNotasRespuesta> {
    return this.service.previsualizar(
      query.asignacionCursoId,
      query.periodoAcademicoId,
      usuario.id,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Consultar la consolidación calculada por competencia' })
  consultar(
    @Query() query: ConsolidacionNotasQueryDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ConsolidacionNotasRespuesta> {
    return this.service.consultar(query.asignacionCursoId, query.periodoAcademicoId, usuario.id);
  }

  @Post('guardar')
  @ApiOperation({ summary: 'Guardar resultados y validaciones de consolidación por competencia' })
  guardar(
    @Query() query: ConsolidacionNotasQueryDto,
    @Body() body: GuardarConsolidacionDto | undefined,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ConsolidacionNotasRespuesta> {
    return this.service.guardar(
      query.asignacionCursoId,
      query.periodoAcademicoId,
      usuario.id,
      body?.validaciones,
      body?.confirmarCierre,
    );
  }
}
