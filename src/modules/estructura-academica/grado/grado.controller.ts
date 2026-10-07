import {
  Body,
  Controller,
  Delete,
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
import { CreateGradoDto } from './dto/create-grado.dto.js';
import { FilterGradoDto } from './dto/filter-grado.dto.js';
import { UpdateGradoDto } from './dto/update-grado.dto.js';
import { GradoService } from './grado.service.js';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Controlador HTTP para gestión de grados académicos y consulta de sus aulas
 */
@ApiTags('grado')
@Controller('/grado')
export class GradoController {
  constructor(private readonly gradoService: GradoService) {}

  /**
   * Registra un nuevo grado escolar
   * @param dto Datos del grado a registrar
   * @returns Grado creado
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Registrar un nuevo grado escolar',
    description: 'Crea un registro de grado escolar en el sistema.',
  })
  @ApiCreatedResponse({ description: 'Grado escolar registrado exitosamente' })
  @ApiBadRequestResponse({ description: 'Datos de entrada inválidos' })
  @ApiConflictResponse({ description: 'El nombre del grado ya se encuentra registrado' })
  async create(@Body() dto: CreateGradoDto) {
    return await this.gradoService.create(dto);
  }

  /**
   * Obtiene la lista de grados escolares vigentes, con opción de incluir secciones por año escolar
   * @param filterDto Filtro opcional con anioEscolarId
   * @returns Catálogo de grados vigentes
   */
  @Get()
  @ApiOperation({
    summary: 'Listar grados escolares vigentes',
    description:
      'Retorna los grados vigentes. Si se envía el query param anioEscolarId, incluye las secciones correspondientes a dicho año lectivo.',
  })
  @ApiQuery({
    name: 'anioEscolarId',
    type: String,
    required: false,
    description:
      'Identificador único (UUID) del año escolar para incluir sus secciones por grado',
    example: 'a1b2c3d4-1234-5678-9abc-def012345678',
  })
  @ApiOkResponse({ description: 'Listado de grados obtenido exitosamente' })
  @ApiNotFoundResponse({ description: 'Año escolar no encontrado' })
  async findAll(@Query() filterDto: FilterGradoDto) {
    return await this.gradoService.findAll(filterDto.anioEscolarId);
  }

  /**
   * Obtiene el detalle de un grado por su identificador UUID
   * @param id Identificador UUID del grado
   * @returns Grado encontrado
   */
  @Get(':id')
  @ApiOperation({
    summary: 'Obtener detalle de un grado por ID',
    description: 'Retorna la información del grado escolar seleccionado.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) del grado',
  })
  @ApiOkResponse({ description: 'Grado encontrado exitosamente' })
  @ApiNotFoundResponse({ description: 'Grado no encontrado' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return await this.gradoService.findOne(id);
  }

  /**
   * Actualiza los datos de un grado escolar
   * @param id Identificador UUID del grado
   * @param dto Datos a actualizar
   * @returns Grado actualizado
   */
  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar un grado por ID',
    description: 'Modifica los datos de un grado escolar existente.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) del grado',
  })
  @ApiOkResponse({ description: 'Grado actualizado exitosamente' })
  @ApiNotFoundResponse({ description: 'Grado no encontrado' })
  @ApiConflictResponse({ description: 'El nuevo nombre ya se encuentra registrado' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGradoDto,
  ) {
    return await this.gradoService.update(id, dto);
  }

  /**
   * Desactiva (soft-delete) un grado escolar
   * @param id Identificador UUID del grado
   * @returns Grado desactivado (vigente = false)
   */
  @Delete(':id')
  @ApiOperation({
    summary: 'Desactivar un grado escolar (borrado lógico)',
    description: 'Marca el grado escolar como no vigente (vigente = false).',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) del grado',
  })
  @ApiOkResponse({ description: 'Grado escolar desactivado exitosamente' })
  @ApiNotFoundResponse({ description: 'Grado no encontrado' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return await this.gradoService.remove(id);
  }
}
