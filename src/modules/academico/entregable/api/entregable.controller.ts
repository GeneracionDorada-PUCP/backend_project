import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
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
import { EntregableService } from '../aplicacion/entregable.service.js';
import { CreateEntregableDto } from './dto/create-entregable.dto.js';
import { UpdateEntregableDto } from './dto/update-entregable.dto.js';
import { EntregableEntity } from '../dominio/entregable.entity.js';
import { estado_entregable } from '../dominio/entregable.types.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('entregable')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('entregable')
export class EntregableController {
  constructor(private readonly entregableService: EntregableService) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE)
  @ApiOperation({ summary: 'Registrar un nuevo entregable académico' })
  @ApiResponse({
    status: 201,
    description: 'Entregable académico registrado exitosamente',
    type: EntregableEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o peso fuera del rango 0-100',
  })
  @ApiResponse({
    status: 404,
    description: 'Asignación, periodo, competencia o entregable padre no encontrado',
  })
  create(@Body() dto: CreateEntregableDto): Promise<EntregableEntity> {
    return this.entregableService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar entregables académicos activos con filtros' })
  @ApiQuery({
    name: 'asignacionCursoId',
    required: false,
    description: 'Filtrar por ID de la asignación de curso (UUID)',
  })
  @ApiQuery({
    name: 'periodoAcademicoId',
    required: false,
    description: 'Filtrar por ID del periodo académico (UUID)',
  })
  @ApiQuery({
    name: 'competenciaId',
    required: false,
    description: 'Filtrar por ID de la competencia (UUID)',
  })
  @ApiQuery({
    name: 'entregablePadreId',
    required: false,
    description: 'Filtrar por ID del entregable padre (UUID)',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    enum: estado_entregable,
    description: 'Filtrar por estado del entregable (BORRADOR, HABILITADO, CERRADO)',
  })
  @ApiQuery({
    name: 'buscar',
    required: false,
    description: 'Búsqueda por texto en título o descripción',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de entregables académicos',
    type: [EntregableEntity],
  })
  findAll(
    @Query('asignacionCursoId') asignacionCursoId?: string,
    @Query('periodoAcademicoId') periodoAcademicoId?: string,
    @Query('competenciaId') competenciaId?: string,
    @Query('entregablePadreId') entregablePadreId?: string,
    @Query('estado') estado?: estado_entregable,
    @Query('buscar') buscar?: string,
  ): Promise<EntregableEntity[]> {
    return this.entregableService.findAll({
      asignacionCursoId,
      periodoAcademicoId,
      competenciaId,
      entregablePadreId,
      estado,
      buscar,
    });
  }

  @Get('asignacion/:asignacionCursoId')
  @ApiOperation({
    summary: 'Obtener entregables correspondientes a una asignación de curso',
  })
  @ApiParam({
    name: 'asignacionCursoId',
    description: 'ID de la asignación de curso (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de entregables de la asignación',
    type: [EntregableEntity],
  })
  findByAsignacionCurso(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
  ): Promise<EntregableEntity[]> {
    return this.entregableService.findByAsignacionCurso(asignacionCursoId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de un entregable por ID' })
  @ApiParam({ name: 'id', description: 'ID del entregable (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle del entregable académico',
    type: EntregableEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Entregable no encontrado o eliminado',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<EntregableEntity> {
    return this.entregableService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE)
  @ApiOperation({ summary: 'Actualizar un entregable académico' })
  @ApiParam({ name: 'id', description: 'ID del entregable (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Entregable académico actualizado exitosamente',
    type: EntregableEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o inconsistencia en entregable padre',
  })
  @ApiResponse({
    status: 404,
    description: 'Entregable no encontrado',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEntregableDto,
  ): Promise<EntregableEntity> {
    return this.entregableService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar lógicamente un entregable académico' })
  @ApiParam({ name: 'id', description: 'ID del entregable (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Entregable eliminado lógicamente exitosamente',
    type: EntregableEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Entregable no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'No se puede eliminar: existen evidencias o sub-entregables vinculados',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<EntregableEntity> {
    return this.entregableService.remove(id);
  }
}
