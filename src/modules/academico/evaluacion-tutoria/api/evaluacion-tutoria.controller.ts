import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import {
  DetalleSeccionTutoriaRespuesta,
  EvaluacionTutoriaService,
} from '../aplicacion/evaluacion-tutoria.service.js';
import { GuardarEvaluacionTutoriaDto } from './dto/guardar-evaluacion-tutoria.dto.js';

@ApiTags('evaluacion-tutoria')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.TUTOR, Rol.DIRECTOR, Rol.ADMINISTRADOR)
@Controller('evaluacion-tutoria')
export class EvaluacionTutoriaController {
  constructor(private readonly service: EvaluacionTutoriaService) {}

  @Get('secciones/:seccionId')
  @ApiOperation({
    summary: 'Consultar la planilla de evaluación de tutoría de una sección y periodo',
  })
  @ApiParam({ name: 'seccionId', description: 'ID de la sección' })
  @ApiQuery({
    name: 'periodoId',
    required: false,
    description: 'ID del periodo académico (opcional, por defecto el abierto)',
  })
  consultar(
    @Param('seccionId', ParseUUIDPipe) seccionId: string,
    @Query('periodoId') periodoId: string | undefined,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<DetalleSeccionTutoriaRespuesta> {
    return this.service.consultar(usuario, seccionId, periodoId);
  }

  @Put('secciones/:seccionId/periodos/:periodoId')
  @ApiOperation({
    summary: 'Guardar la evaluación de tutoría (conducta y apreciaciones) de una sección',
  })
  @ApiParam({ name: 'seccionId', description: 'ID de la sección' })
  @ApiParam({ name: 'periodoId', description: 'ID del periodo académico' })
  guardar(
    @Param('seccionId', ParseUUIDPipe) seccionId: string,
    @Param('periodoId', ParseUUIDPipe) periodoId: string,
    @Body() dto: GuardarEvaluacionTutoriaDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<{ mensaje: string; totalGuardados: number }> {
    return this.service.guardar(usuario, seccionId, periodoId, dto);
  }
}

