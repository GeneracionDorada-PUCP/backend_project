import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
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
import { EspaciosService } from '../aplicacion/espacios.service.js';
import { ActualizarEspacioDto } from './dto/actualizar-espacio.dto.js';
import { CrearEspacioDto } from './dto/crear-espacio.dto.js';
import { FiltroEspaciosDto } from './dto/filtro-espacios.dto.js';
import { EspacioRespuesta } from './respuestas/espacio.respuesta.js';

/**
 * @description Espacios (aulas y salas) del colegio. Solo el Director los administra.
 */
@ApiTags('Estructura escolar · Espacios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR)
@Controller('espacios')
export class EspaciosController {
  constructor(private readonly espacios: EspaciosService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar los espacios',
    description: 'Devuelve los espacios ordenados por nombre; se puede filtrar por estado y tipo.',
  })
  @ApiOkResponse({ type: [EspacioRespuesta] })
  listar(@Query() filtro: FiltroEspaciosDto): Promise<EspacioRespuesta[]> {
    return this.espacios.listar(filtro);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar un espacio' })
  @ApiOkResponse({ type: EspacioRespuesta })
  @ApiNotFoundResponse({ description: 'El espacio no existe (ESPACIO_NO_ENCONTRADO)' })
  obtener(@Param('id', ParseUUIDPipe) id: string): Promise<EspacioRespuesta> {
    return this.espacios.obtener(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Auditar('CREAR_ESPACIO', 'espacio')
  @ApiOperation({ summary: 'Agregar un espacio' })
  @ApiCreatedResponse({ type: EspacioRespuesta })
  @ApiBadRequestResponse({ description: 'Los datos no cumplen las reglas' })
  @ApiConflictResponse({
    description: 'Ya existe un espacio con ese nombre (ESPACIO_NOMBRE_DUPLICADO)',
  })
  crear(@Body() dto: CrearEspacioDto): Promise<EspacioRespuesta> {
    return this.espacios.crear(dto);
  }

  @Patch(':id')
  @Auditar('MODIFICAR_ESPACIO', 'espacio')
  @ApiOperation({
    summary: 'Modificar un espacio',
    description: 'Cambia solo los datos enviados; los demás se conservan.',
  })
  @ApiOkResponse({ type: EspacioRespuesta })
  @ApiNotFoundResponse({ description: 'El espacio no existe (ESPACIO_NO_ENCONTRADO)' })
  @ApiConflictResponse({
    description:
      'El nombre ya es de otro espacio (ESPACIO_NOMBRE_DUPLICADO) o la capacidad queda por debajo del aforo de una sección que lo usa como aula base (ESPACIO_CAPACIDAD_INSUFICIENTE)',
  })
  modificar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarEspacioDto,
  ): Promise<EspacioRespuesta> {
    return this.espacios.modificar(id, dto);
  }

  @Patch(':id/desactivar')
  @Auditar('DESACTIVAR_ESPACIO', 'espacio')
  @ApiOperation({
    summary: 'Desactivar un espacio',
    description: 'Si ya estaba inactivo no hace nada. No se desactiva un espacio en uso.',
  })
  @ApiOkResponse({ type: EspacioRespuesta })
  @ApiNotFoundResponse({ description: 'El espacio no existe (ESPACIO_NO_ENCONTRADO)' })
  @ApiConflictResponse({
    description:
      'Lo usa una sección como aula base o una clase en un año no cerrado (ESPACIO_EN_USO); el detalle dice dónde',
  })
  desactivar(@Param('id', ParseUUIDPipe) id: string): Promise<EspacioRespuesta> {
    return this.espacios.desactivar(id);
  }

  @Patch(':id/reactivar')
  @Auditar('REACTIVAR_ESPACIO', 'espacio')
  @ApiOperation({
    summary: 'Reactivar un espacio',
    description: 'Si ya estaba activo no hace nada.',
  })
  @ApiOkResponse({ type: EspacioRespuesta })
  @ApiNotFoundResponse({ description: 'El espacio no existe (ESPACIO_NO_ENCONTRADO)' })
  reactivar(@Param('id', ParseUUIDPipe) id: string): Promise<EspacioRespuesta> {
    return this.espacios.reactivar(id);
  }
}
