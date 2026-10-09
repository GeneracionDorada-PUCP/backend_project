import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AnioEscolarService } from '../aplicacion/anio-escolar.service.js';
import { CreateAnioEscolarDto } from './dto/create-anio-escolar.dto.js';
import { UpdateAnioEscolarDto } from './dto/update-anio-escolar.dto.js';
import { AnioEscolarEntity } from '../dominio/anio-escolar.entity.js';
import { estado_anio_escolar } from '../dominio/anio-escolar.types.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('anio-escolar')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('anio-escolar')
export class AnioEscolarController {
  constructor(private readonly anioEscolarService: AnioEscolarService) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar un nuevo año escolar' })
  @ApiResponse({
    status: 201,
    description: 'Año escolar registrado exitosamente',
    type: AnioEscolarEntity,
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos o fechas incongruentes' })
  @ApiResponse({ status: 409, description: 'Conflicto por duplicidad de año o año ya activo' })
  create(@Body() dto: CreateAnioEscolarDto): Promise<AnioEscolarEntity> {
    return this.anioEscolarService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar años escolares con filtros opcionales' })
  @ApiQuery({
    name: 'institucionId',
    required: false,
    description: 'Filtrar por ID de la institución (UUID)',
  })
  @ApiQuery({
    name: 'anio',
    required: false,
    type: Number,
    description: 'Filtrar por año lectivo',
  })
  @ApiQuery({
    name: 'activo',
    required: false,
    enum: estado_anio_escolar,
    description: 'Filtrar por estado del año escolar',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de años escolares',
    type: [AnioEscolarEntity],
  })
  findAll(
    @Query('institucionId') institucionId?: string,
    @Query('anio') anio?: string,
    @Query('activo') activo?: estado_anio_escolar,
  ): Promise<AnioEscolarEntity[]> {
    return this.anioEscolarService.findAll({
      institucionId,
      anio: anio ? parseInt(anio, 10) : undefined,
      activo,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de un año escolar por ID' })
  @ApiParam({ name: 'id', description: 'ID del año escolar (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle del año escolar',
    type: AnioEscolarEntity,
  })
  @ApiResponse({ status: 404, description: 'Año escolar no encontrado' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<AnioEscolarEntity> {
    return this.anioEscolarService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar un año escolar' })
  @ApiParam({ name: 'id', description: 'ID del año escolar (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Año escolar actualizado exitosamente',
    type: AnioEscolarEntity,
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos o fechas incongruentes' })
  @ApiResponse({ status: 404, description: 'Año escolar no encontrado' })
  @ApiResponse({ status: 409, description: 'Conflicto de unicidad' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnioEscolarDto,
  ): Promise<AnioEscolarEntity> {
    return this.anioEscolarService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar un año escolar' })
  @ApiParam({ name: 'id', description: 'ID del año escolar (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Año escolar eliminado exitosamente',
    type: AnioEscolarEntity,
  })
  @ApiResponse({ status: 404, description: 'Año escolar no encontrado' })
  @ApiResponse({
    status: 409,
    description: 'No se puede eliminar porque tiene entidades dependientes asociadas',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<AnioEscolarEntity> {
    return this.anioEscolarService.remove(id);
  }
}
