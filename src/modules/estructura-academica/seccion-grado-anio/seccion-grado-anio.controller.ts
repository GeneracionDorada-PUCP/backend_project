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
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { AsignarTutorDto } from './dto/asignar-tutor.dto.js';
import { CreateSeccionGradoAnioDto } from './dto/create-seccion-grado-anio.dto.js';
import { FilterSeccionDisponibleDto } from './dto/filter-seccion-disponible.dto.js';
import { FilterSeccionGradoAnioDto } from './dto/filter-seccion-grado-anio.dto.js';
import { UpdateSeccionGradoAnioDto } from './dto/update-seccion-grado-anio.dto.js';
import {
  SeccionDisponibleTutoriaResponse,
  SeccionGradoAnioService,
} from './seccion-grado-anio.service.js';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Controlador HTTP para gestión y configuración de secciones por grado y año escolar (AC/OP 1.5)
 */
@ApiTags('seccion-grado-anio')
@Controller('/seccion-grado-anio')
export class SeccionGradoAnioController {
  constructor(private readonly service: SeccionGradoAnioService) {}

  /**
   * Registra una nueva sección para un grado y año escolar determinado
   * @param dto Datos de la nueva sección a registrar
   * @returns Sección creada con relaciones
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Crear una sección grado año',
    description:
      'Registra una nueva sección validando la vigencia del grado, existencia del año escolar, unicidad de nombre por grado/año y tutor.',
  })
  @ApiCreatedResponse({ description: 'Sección creada exitosamente' })
  @ApiBadRequestResponse({
    description: 'El grado está inactivo o el docente tutor está inactivo',
  })
  @ApiNotFoundResponse({
    description: 'El grado, año escolar o docente tutor no existen',
  })
  @ApiConflictResponse({
    description:
      'Ya existe una sección con ese nombre para el grado y año escolar especificado, o conflicto de tutoría',
  })
  async create(@Body() dto: CreateSeccionGradoAnioDto) {
    return await this.service.create(dto);
  }

  /**
   * Obtiene la lista de secciones de un año escolar con filtro opcional de grado
   * @param filtro Parámetros de consulta (anioEscolarId obligatorio, gradoId opcional)
   * @returns Catálogo de secciones del año escolar con sus relaciones
   */
  @Get()
  @ApiOperation({
    summary: 'Listar secciones por año escolar y grado',
    description:
      'Retorna las secciones registradas para un año escolar determinado (obligatorio), opcionalmente filtradas por grado.',
  })
  @ApiQuery({
    name: 'anioEscolarId',
    type: String,
    required: true,
    description: 'Identificador único (UUID) del año escolar a consultar',
    example: 'a1b2c3d4-1234-5678-9abc-def012345678',
  })
  @ApiQuery({
    name: 'gradoId',
    type: String,
    required: false,
    description: 'Identificador único (UUID) del grado escolar para filtrar',
    example: 'b2c3d4e5-2345-6789-0abc-def123456789',
  })
  @ApiOkResponse({ description: 'Listado de secciones obtenido exitosamente' })
  @ApiNotFoundResponse({ description: 'El año escolar o el grado no existen' })
  async findAll(@Query() filtro: FilterSeccionGradoAnioDto) {
    return await this.service.findAll(filtro);
  }

  /**
   * Obtiene la lista de secciones disponibles para tutoría en un año escolar específico
   * (Colocado antes de :id para evitar colisiones de rutas)
   * @param filterDto DTO que contiene el identificador UUID del año escolar
   * @returns Lista de secciones sin tutor asignado
   */
  @Get('disponibles-tutoria')
  @ApiOperation({
    summary: 'Consultar secciones disponibles para asignación de tutor',
    description:
      'Retorna las secciones de un año escolar determinado que no cuentan con docente tutor asignado (docente_tutor_id es null).',
  })
  @ApiQuery({
    name: 'anioEscolarId',
    type: String,
    required: true,
    description: 'Identificador único (UUID) del año escolar',
    example: 'a1b2c3d4-1234-5678-9abc-def012345678',
  })
  @ApiOkResponse({
    description: 'Lista de secciones disponibles obtenida exitosamente',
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
   * @param id Identificador UUID de la sección
   * @param dto DTO con el ID del docente o nulo para desasignar
   * @returns Sección actualizada con datos de grado, año escolar y docente tutor
   */
  @Patch(':id/tutor')
  @ApiOperation({
    summary: 'Asignar o desasignar docente tutor a una sección',
    description:
      'Asigna un docente activo como tutor de la sección, validando que no tenga tutor previo. Si el docenteId es omitido o nulo, remueve la tutoría.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) de la sección grado año',
    example: 'e1f2a3b4-1234-5678-9abc-def012345678',
  })
  @ApiOkResponse({
    description: 'Tutor de la sección actualizado exitosamente',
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
  ) {
    return await this.service.asignarTutor(id, dto);
  }

  /**
   * Obtiene la información detallada de una sección por su identificador UUID
   * @param id Identificador UUID de la sección
   * @returns Datos de la sección junto a su grado, año escolar y docente tutor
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
  })
  @ApiOkResponse({ description: 'Sección encontrada exitosamente' })
  @ApiNotFoundResponse({ description: 'Sección no encontrada' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return await this.service.findOne(id);
  }

  /**
   * Actualiza los datos de una sección existente
   * @param id Identificador UUID de la sección
   * @param dto Datos a actualizar (nombre, aforo, docenteTutorId)
   * @returns Sección actualizada
   */
  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar una sección por ID',
    description:
      'Actualiza el nombre, aforo o tutor de la sección, validando unicidad de nombre y estado del docente.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) de la sección',
  })
  @ApiOkResponse({ description: 'Sección actualizada exitosamente' })
  @ApiBadRequestResponse({ description: 'El docente asignado como tutor está inactivo' })
  @ApiNotFoundResponse({ description: 'Sección o docente no encontrado' })
  @ApiConflictResponse({ description: 'Conflicto de unicidad de nombre o tutoría previa' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSeccionGradoAnioDto,
  ) {
    return await this.service.update(id, dto);
  }
}
