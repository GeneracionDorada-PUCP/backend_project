import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CompetenciasExigiblesService } from '../aplicacion/competencias-exigibles.service.js';
import { CreateCompetenciaExigibleDto } from './dto/create-competencia-exigible.dto.js';
import type { CompetenciasExigiblesRespuesta } from '../dominio/competencias-exigibles.types.js';

@ApiTags('competencias-exigibles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('asignaciones-curso')
export class CompetenciasExigiblesController {
  constructor(private readonly service: CompetenciasExigiblesService) {}

  @Get(':asignacionCursoId/competencias-exigibles')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE)
  @ApiOperation({ summary: 'Consultar competencias exigibles de una asignación' })
  @ApiParam({ name: 'asignacionCursoId', description: 'ID de la asignación de curso' })
  @ApiResponse({ status: 200, description: 'Contexto curricular de la asignación' })
  consultar(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
  ): Promise<CompetenciasExigiblesRespuesta> {
    return this.service.consultar(asignacionCursoId);
  }

  @Post('competencias-exigibles')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Asociar una competencia exigible a componente y grado' })
  asociar(@Body() dto: CreateCompetenciaExigibleDto) {
    return this.service.asociar(dto);
  }
}
