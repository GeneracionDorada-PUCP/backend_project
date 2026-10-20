import { Body, Controller, Get, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ConfiguracionHorarioService } from '../aplicacion/configuracion-horario.service.js';
import { GuardarConfiguracionHorarioDto } from './dto/guardar-configuracion-horario.dto.js';

@ApiTags('Horarios · Configuración de jornada')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.ADMINISTRADOR)
@Controller('horarios/configuracion')
export class ConfiguracionHorarioController {
  constructor(private readonly configuracion: ConfiguracionHorarioService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Consultar configuración horaria de un año escolar' })
  @ApiOkResponse({ description: 'Parámetros, recesos, franjas generadas y permisos de edición' })
  consultar(@Param('id', ParseUUIDPipe) anioEscolarId: string): Promise<Record<string, unknown>> {
    return this.configuracion.consultar(anioEscolarId);
  }

  @Put(':id')
  @Auditar('CONFIGURAR_JORNADA', 'configuracion_horario')
  @ApiOperation({ summary: 'Crear o actualizar la configuración horaria de un año escolar' })
  guardar(
    @Param('id', ParseUUIDPipe) anioEscolarId: string,
    @Body() dto: GuardarConfiguracionHorarioDto,
  ): Promise<Record<string, unknown>> {
    return this.configuracion.guardar(anioEscolarId, dto);
  }
}
