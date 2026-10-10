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
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { AsignarTutorDto } from './dto/asignar-tutor.dto.js';
import { CreateSeccionGradoAnioDto } from './dto/create-seccion-grado-anio.dto.js';
import { FilterSeccionDisponibleDto } from './dto/filter-seccion-disponible.dto.js';
import { FilterSeccionGradoAnioDto } from './dto/filter-seccion-grado-anio.dto.js';
import { UpdateSeccionGradoAnioDto } from './dto/update-seccion-grado-anio.dto.js';
import { SeccionesGradoAnioService } from '../aplicacion/secciones-grado-anio.service.js';
import { SeccionGradoAnioEntity } from '../dominio/seccion-grado-anio.entity.js';
import { SeccionDisponibleEntity } from '../dominio/seccion-disponible.entity.js';
import { SeccionDisponibleTutoriaResponse } from '../dominio/seccion-grado-anio.types.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';

/**
 * @description Controlador HTTP para gestión y configuración de secciones por grado y año escolar
 */
@ApiTags('seccion-grado-anio')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('seccion-grado-anio')
export class SeccionesGradoAnioController {
  constructor(private readonly service: SeccionesGradoAnioService) {}

  /**
   * Registra una nueva sección para un grado y año escolar determinado
   */
  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Crear una sección grado año',
    description:
      'Registra una nueva sección validando la vigencia del grado, existencia del año escolar, aforo mayor a 0 y unicidad de nombre y tutor por año.',
  })
  @ApiCreatedResponse({
    description: 'Sección creada exitosamente',
    type: SeccionGradoAnioEntity,
  })
  @ApiBadRequestResponse({
    description: 'El grado está inactivo, aforo menor o igual a 0, o docente tutor inactivo',
  })
  @ApiNotFoundResponse({
    description: 'El grado, año escolar o docente tutor no existen',
  })
  @ApiConflictResponse({
    description:
      'Ya existe una sección con ese nombre para el grado y año escolar especificado, o colisión de tutor',
  })
  async create(@Body() dto: CreateSeccionGradoAnioDto): Promise<SeccionGradoAnioEntity> {
    return await this.service.create(dto);
  }

  /**
   * Obtiene la lista de secciones de un año escolar con filtro opcional de grado
   */
  @Get()
  @ApiOperation({
    summary: 'Listar secciones por año escolar y grado',
    description:
      'Retorna las secciones registradas para un año escolar determinado (obligatorio), opcionalmente filtradas por grado.',
  })
  @ApiOkResponse({
    description: 'Listado de secciones obtenido exitosamente',
    type: [SeccionGradoAnioEntity],
  })
  @ApiNotFoundResponse({ description: 'El año escolar o el grado no existen' })
  async findAll(
    @Query() filtro: FilterSeccionGradoAnioDto,
  ): Promise<SeccionGradoAnioEntity[]> {
    return await this.service.findAll(filtro);
  }

  /**
   * Obtiene la lista de secciones disponibles para tutoría en un año escolar específico
   */
  @Get('disponibles-tutoria')
  @ApiOperation({
    summary: 'Consultar secciones disponibles para asignación de tutor',
    description:
      'Retorna las secciones de un año escolar determinado que no cuentan con docente tutor asignado (tutor_docente_id es null).',
  })
  @ApiOkResponse({
    description: 'Lista de secciones disponibles obtenida exitosamente',
    type: [SeccionDisponibleEntity],
  })
  @ApiNotFoundResponse({
    description: 'Año escolar no encontrado',
  })
  async findDisponiblesTutoria(
    @Query() filterDto: FilterSeccionDisponibleDto,
  ): Promise<SeccionDisponibleTutoriaResponse[]> {
    return await this.service.findDisponiblesTutoria(filterDto.anioEscolarId);
  }

  /**
   * Asigna o desasigna el docente tutor a una sección específica
   */
  @Patch(':id/tutor')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Asignar o desasignar docente tutor a una sección',
    description:
      'Asigna un docente activo como tutor de la sección, validando que no tenga tutor previo. Si el docenteId es omitido o nulo, remueve la tutoría.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) de la sección grado año',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiOkResponse({
    description: 'Tutor de la sección actualizado exitosamente',
    type: SeccionGradoAnioEntity,
  })
  @ApiBadRequestResponse({
    description: 'El docente seleccionado se encuentra inactivo y no puede ser tutor',
  })
  @ApiNotFoundResponse({
    description: 'La sección o el docente no fueron encontrados',
  })
  @ApiConflictResponse({
    description:
      'La sección ya cuenta con un tutor asignado, o el docente ya es tutor en otra sección en el mismo año escolar',
  })
  async asignarTutor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AsignarTutorDto,
  ): Promise<SeccionGradoAnioEntity> {
    return await this.service.asignarTutor(id, dto);
  }

  /**
   * Obtiene la información detallada de una sección por su identificador UUID
   */
  @Get(':id')
  @ApiOperation({
    summary: 'Obtener el detalle de una sección por ID',
    description: 'Retorna los datos de la sección junto a su grado, año escolar y docente tutor.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) de la sección',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiOkResponse({
    description: 'Sección encontrada exitosamente',
    type: SeccionGradoAnioEntity,
  })
  @ApiNotFoundResponse({ description: 'Sección no encontrada' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SeccionGradoAnioEntity> {
    return await this.service.findOne(id);
  }

  /**
   * Actualiza los datos de una sección existente
   */
  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Actualizar una sección por ID',
    description:
      'Actualiza el nombre, aforo o tutor de la sección, validando unicidad de nombre y estado del docente.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) de la sección',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiOkResponse({
    description: 'Sección actualizada exitosamente',
    type: SeccionGradoAnioEntity,
  })
  @ApiBadRequestResponse({
    description: 'El docente asignado como tutor está inactivo o aforo menor o igual a 0',
  })
  @ApiNotFoundResponse({ description: 'Sección o docente no encontrado' })
  @ApiConflictResponse({ description: 'Conflicto de unicidad de nombre o tutoría previa' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSeccionGradoAnioDto,
  ): Promise<SeccionGradoAnioEntity> {
    return await this.service.update(id, dto);
  }
}
