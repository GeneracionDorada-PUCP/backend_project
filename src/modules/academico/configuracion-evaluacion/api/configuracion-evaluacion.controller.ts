import { Body, Controller, Get, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ConfiguracionEvaluacionService } from '../aplicacion/configuracion-evaluacion.service.js';
import { ConfiguracionEvaluacionEntity } from '../dominio/configuracion-evaluacion.entity.js';
import { GuardarConfiguracionEvaluacionDto } from './dto/guardar-configuracion-evaluacion.dto.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';

/**
 * @description Endpoints del régimen de calificación (AC-H23). El Director define si el año
 * escolar se califica con letras (AD, A, B, C) o con notas de 0 a 20 y su tabla de equivalencias.
 */
@ApiTags('configuracion-evaluacion')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('configuracion-evaluacion')
export class ConfiguracionEvaluacionController {
  constructor(
    private readonly configuracionEvaluacionService: ConfiguracionEvaluacionService,
  ) {}

  @Get('anio-escolar/:anioEscolarId')
  @ApiOperation({ summary: 'Obtener el régimen de calificación de un año escolar' })
  @ApiParam({ name: 'anioEscolarId', description: 'ID del año escolar (UUID)' })
  @ApiResponse({
    status: 200,
    description:
      'Régimen de calificación; si aún no se configuró, `configurada` es false y no trae tabla',
    type: ConfiguracionEvaluacionEntity,
  })
  @ApiResponse({ status: 404, description: 'Año escolar no encontrado' })
  obtener(
    @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
  ): Promise<ConfiguracionEvaluacionEntity> {
    return this.configuracionEvaluacionService.obtenerPorAnioEscolar(anioEscolarId);
  }

  @Put('anio-escolar/:anioEscolarId')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @Auditar('GUARDAR_CONFIGURACION_EVALUACION', 'configuracion_evaluacion')
  @ApiOperation({
    summary: 'Guardar el régimen de calificación y su tabla de equivalencias',
  })
  @ApiParam({ name: 'anioEscolarId', description: 'ID del año escolar (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Régimen de calificación guardado',
    type: ConfiguracionEvaluacionEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Tabla de equivalencias incompleta, con vacíos o con solapamientos',
  })
  @ApiResponse({ status: 404, description: 'Año escolar no encontrado' })
  @ApiResponse({
    status: 409,
    description: 'Ya hay notas registradas o actas cerradas: no se puede modificar el régimen',
  })
  guardar(
    @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
    @Body() dto: GuardarConfiguracionEvaluacionDto,
  ): Promise<ConfiguracionEvaluacionEntity> {
    return this.configuracionEvaluacionService.guardar(anioEscolarId, dto);
  }
}
