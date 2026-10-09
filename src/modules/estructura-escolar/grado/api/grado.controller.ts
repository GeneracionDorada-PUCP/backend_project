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
import { CreateGradoDto } from './dto/create-grado.dto.js';
import { FilterGradoDto } from './dto/filter-grado.dto.js';
import { UpdateGradoDto } from './dto/update-grado.dto.js';
import { GradoService } from '../aplicacion/grado.service.js';
import { GradoEntity } from '../dominio/grado.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

/**
 * @description Controlador HTTP para gestión de grados académicos y consulta de sus aulas
 */
@ApiTags('grado')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('grado')
export class GradoController {
  constructor(private readonly gradoService: GradoService) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Registrar un nuevo grado escolar',
    description: 'Crea un registro de grado escolar en el sistema.',
  })
  @ApiCreatedResponse({
    description: 'Grado escolar registrado exitosamente',
    type: GradoEntity,
  })
  @ApiBadRequestResponse({ description: 'Datos de entrada inválidos o edadInferior > edadSuperior' })
  @ApiConflictResponse({ description: 'El nombre del grado ya se encuentra registrado' })
  async create(@Body() dto: CreateGradoDto): Promise<GradoEntity> {
    return await this.gradoService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar grados escolares',
    description:
      'Retorna los grados vigentes no eliminados. Si se envía el query param anioEscolarId, incluye las secciones correspondientes a dicho año lectivo.',
  })
  @ApiOkResponse({
    description: 'Listado de grados obtenido exitosamente',
    type: [GradoEntity],
  })
  @ApiNotFoundResponse({ description: 'Año escolar no encontrado' })
  async findAll(@Query() filterDto: FilterGradoDto): Promise<GradoEntity[]> {
    return await this.gradoService.findAll(filterDto);
  }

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
  @ApiOkResponse({
    description: 'Grado encontrado exitosamente',
    type: GradoEntity,
  })
  @ApiNotFoundResponse({ description: 'Grado no encontrado' })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<GradoEntity> {
    return await this.gradoService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Actualizar un grado por ID',
    description: 'Modifica los datos de un grado escolar existente.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) del grado',
  })
  @ApiOkResponse({
    description: 'Grado actualizado exitosamente',
    type: GradoEntity,
  })
  @ApiBadRequestResponse({ description: 'Datos de entrada inválidos o edadInferior > edadSuperior' })
  @ApiNotFoundResponse({ description: 'Grado no encontrado' })
  @ApiConflictResponse({ description: 'El nuevo nombre ya se encuentra registrado' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGradoDto,
  ): Promise<GradoEntity> {
    return await this.gradoService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Desactivar un grado escolar (borrado lógico)',
    description: 'Marca el grado escolar con fecha de eliminación y desactiva su vigencia.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Identificador único (UUID) del grado',
  })
  @ApiOkResponse({
    description: 'Grado escolar desactivado exitosamente',
    type: GradoEntity,
  })
  @ApiNotFoundResponse({ description: 'Grado no encontrado' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<GradoEntity> {
    return await this.gradoService.remove(id);
  }
}
