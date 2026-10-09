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
import { HorarioService } from '../aplicacion/horario.service.js';
import { CreateHorarioDto } from './dto/create-horario.dto.js';
import { UpdateHorarioDto } from './dto/update-horario.dto.js';
import { HorarioEntity } from '../dominio/horario.entity.js';
import { estado_horario } from '../dominio/horario.types.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('horario')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('horario')
export class HorarioController {
  constructor(private readonly service: HorarioService) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar un nuevo horario escolar' })
  @ApiResponse({
    status: 201,
    description: 'Horario creado exitosamente',
    type: HorarioEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o sección/aprobador no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'Ya existe un horario para la sección indicada',
  })
  create(@Body() dto: CreateHorarioDto): Promise<HorarioEntity> {
    return this.service.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar horarios escolares' })
  @ApiQuery({
    name: 'seccionGradoAnioId',
    required: false,
    description: 'Filtrar por ID de la sección (UUID)',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    enum: estado_horario,
    description: 'Filtrar por estado del horario (BORRADOR / PUBLICADO)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de horarios escolares',
    type: [HorarioEntity],
  })
  findAll(
    @Query('seccionGradoAnioId') seccionGradoAnioId?: string,
    @Query('estado') estado?: estado_horario,
  ): Promise<HorarioEntity[]> {
    return this.service.findAll({ seccionGradoAnioId, estado });
  }

  @Get('seccion/:seccionId')
  @ApiOperation({ summary: 'Obtener horario correspondiente a una sección' })
  @ApiParam({
    name: 'seccionId',
    description: 'ID de la sección grado año (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Detalle del horario de la sección',
    type: HorarioEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Horario no encontrado para la sección',
  })
  findBySeccion(
    @Param('seccionId', ParseUUIDPipe) seccionId: string,
  ): Promise<HorarioEntity> {
    return this.service.findBySeccion(seccionId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de un horario por ID' })
  @ApiParam({ name: 'id', description: 'ID del horario (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle del horario',
    type: HorarioEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Horario no encontrado',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<HorarioEntity> {
    return this.service.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar un horario escolar' })
  @ApiParam({ name: 'id', description: 'ID del horario (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Horario actualizado exitosamente',
    type: HorarioEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos',
  })
  @ApiResponse({
    status: 404,
    description: 'Horario no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'Violación de restricción única',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHorarioDto,
  ): Promise<HorarioEntity> {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar un horario escolar' })
  @ApiParam({ name: 'id', description: 'ID del horario (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Horario eliminado exitosamente',
    type: HorarioEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Horario no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'No se puede eliminar: existen asignaciones de curso asociadas',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<HorarioEntity> {
    return this.service.remove(id);
  }
}
