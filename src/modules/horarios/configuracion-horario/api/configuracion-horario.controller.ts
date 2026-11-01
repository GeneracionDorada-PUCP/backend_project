import { Body, Controller, Get, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ConfiguracionHorarioService } from '../aplicacion/configuracion-horario.service.js';
import { GuardarConfiguracionHorarioDto } from './dto/guardar-configuracion-horario.dto.js';
import { ConfiguracionHorarioRespuesta } from './respuestas/configuracion-horario.respuesta.js';

/**
 * @description Endpoints de la jornada escolar de un año (hora de inicio, duración de la hora
 * pedagógica, cantidad de horas y recesos). Rol: Director; el Administrador arma los horarios con la jornada
 * ya configurada pero no la modifica.
 */
@ApiTags('Horarios · Configuración de jornada')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR)
@Controller('horarios/configuracion')
export class ConfiguracionHorarioController {
  constructor(private readonly configuracion: ConfiguracionHorarioService) {}

  @Get(':anioEscolarId')
  @ApiOperation({
    summary: 'Consultar la configuración horaria de un año escolar',
    description:
      'Devuelve los parámetros, los recesos, las franjas generadas y si la jornada todavía se puede modificar. Si el año aún no tiene jornada, responde 404 con el código JORNADA_NO_CONFIGURADA.',
  })
  @ApiOkResponse({ type: ConfiguracionHorarioRespuesta })
  @ApiNotFoundResponse({ description: 'El año escolar aún no tiene jornada configurada' })
  consultar(
    @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
  ): Promise<ConfiguracionHorarioRespuesta> {
    return this.configuracion.consultar(anioEscolarId);
  }

  @Put(':anioEscolarId')
  @Auditar('CONFIGURAR_JORNADA', 'configuracion_horario')
  @ApiOperation({
    summary: 'Crear o actualizar la configuración horaria de un año escolar',
    description:
      'Regenera las franjas con los nuevos parámetros sin cambiar su identificador, de modo que los horarios ya armados siguen usándolas. Solo se puede modificar antes de que inicien las clases y con el año sin cerrar.',
  })
  @ApiOkResponse({ type: ConfiguracionHorarioRespuesta })
  @ApiBadRequestResponse({ description: 'Los parámetros no forman una jornada válida' })
  @ApiNotFoundResponse({ description: 'El año escolar no existe' })
  @ApiConflictResponse({
    description:
      'El año está cerrado (ANIO_CERRADO), las clases ya iniciaron (CLASES_INICIADAS) o se quita una hora que algún horario usa (FRANJA_EN_USO)',
  })
  guardar(
    @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
    @Body() dto: GuardarConfiguracionHorarioDto,
  ): Promise<ConfiguracionHorarioRespuesta> {
    return this.configuracion.guardar(anioEscolarId, dto);
  }
}
