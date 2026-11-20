import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import {
  AniosEscolaresDirectorService,
  AnioEscolarConConfiguracionRespuesta,
} from '../aplicacion/anios-escolares-director.service.js';
import { CreateAnioEscolarCompletoDto } from './dto/create-anio-escolar-completo.dto.js';
import { UpdateAnioEscolarCompletoDto } from './dto/update-anio-escolar-completo.dto.js';
import { CambiarEstadoAnioDto } from './dto/cambiar-estado-anio.dto.js';

/**
 * @description Controlador para la gestión completa de años escolares
 * por parte del Director. Integra año escolar + configuración financiera
 * (pensiones y cronograma) en una sola capa de API.
 *
 * Ruta base: /anios-escolares
 */
@ApiTags('anios-escolares (Director)')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
@ApiForbiddenResponse({ description: 'Solo el Director puede acceder a estos endpoints' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR)
@Controller('anios-escolares')
export class AniosEscolaresDirectorController {
  constructor(private readonly service: AniosEscolaresDirectorService) {}

  /**
   * GET /anios-escolares
   * Lista todos los años escolares de la institución con su configuración
   * financiera incrustada, ordenados por año descendente.
   */
  @Get()
  @ApiOperation({
    summary: 'Listar años escolares con configuración financiera',
    description:
      'Devuelve todos los años escolares de la institución activa, ' +
      'cada uno con su configuración de pensiones y cronograma. ' +
      'Incluye los flags `tieneObligacionesGeneradas` y `tieneMatriculas` para saber si la config es editable.',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de años escolares con configuración financiera incrustada',
  })
  listar(): Promise<AnioEscolarConConfiguracionRespuesta[]> {
    return this.service.listar();
  }

  /**
   * POST /anios-escolares
   * Crea un nuevo año escolar junto con su configuración financiera y
   * cronograma de pensiones en una sola transacción.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Crear año escolar con configuración financiera',
    description:
      'Crea el año escolar (siempre en estado POR_ABRIR), la configuración de pensiones ' +
      'y el cronograma en una sola transacción atómica. ' +
      'Falla si ya existe otro año en POR_ABRIR o si el año ya está registrado.',
  })
  @ApiResponse({ status: 201, description: 'Año escolar creado exitosamente' })
  @ApiResponse({
    status: 400,
    description:
      'Validación fallida: ya existe un año POR_ABRIR, fechas inválidas o cronograma incorrecto',
  })
  @ApiResponse({ status: 409, description: 'El año ya está registrado para esta institución' })
  crear(
    @Body() dto: CreateAnioEscolarCompletoDto,
  ): Promise<AnioEscolarConConfiguracionRespuesta> {
    return this.service.crear(dto);
  }

  /**
   * PATCH /anios-escolares/:id
   * Edita el año escolar y/o su configuración financiera.
   * Las restricciones dependen del estado actual del año:
   *   - POR_ABRIR: permite editar fechas, num_periodos y config financiera.
   *   - ACTIVO: solo permite editar config financiera si no hay obligaciones generadas.
   *   - CERRADO: rechaza cualquier edición.
   */
  @Patch(':id')
  @ApiOperation({
    summary: 'Editar año escolar y/o configuración financiera',
    description:
      'Actualiza parcialmente el año escolar. ' +
      'En estado POR_ABRIR se rechaza si ya tiene matrículas registradas. ' +
      'Los campos `fecha_inicio`, `fecha_fin` y `num_periodos` solo se aceptan en estado POR_ABRIR. ' +
      'Los campos financieros solo se aceptan si no está CERRADO y no tiene obligaciones generadas.',
  })
  @ApiParam({ name: 'id', description: 'UUID del año escolar' })
  @ApiResponse({ status: 200, description: 'Año escolar actualizado' })
  @ApiResponse({
    status: 400,
    description: 'Estado no permite la edición solicitada o validación fallida',
  })
  @ApiResponse({ status: 404, description: 'Año escolar no encontrado' })
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnioEscolarCompletoDto,
  ): Promise<AnioEscolarConConfiguracionRespuesta> {
    return this.service.actualizar(id, dto);
  }

  /**
   * PATCH /anios-escolares/:id/estado
   * Cambia el estado del año escolar.
   * Transiciones permitidas:
   *   POR_ABRIR → ACTIVO  (solo si no hay otro año ACTIVO)
   *   ACTIVO    → CERRADO
   */
  @Patch(':id/estado')
  @ApiOperation({
    summary: 'Cambiar estado del año escolar',
    description:
      'Permite las transiciones: POR_ABRIR → ACTIVO (requiere que no haya otro año en curso) ' +
      'y ACTIVO → CERRADO. No se puede revertir un año cerrado.',
  })
  @ApiParam({ name: 'id', description: 'UUID del año escolar' })
  @ApiResponse({ status: 200, description: 'Estado actualizado correctamente' })
  @ApiResponse({
    status: 400,
    description: 'Transición no permitida o ya existe un año en curso',
  })
  @ApiResponse({ status: 404, description: 'Año escolar no encontrado' })
  cambiarEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CambiarEstadoAnioDto,
  ): Promise<AnioEscolarConConfiguracionRespuesta> {
    return this.service.cambiarEstado(id, dto);
  }
}
