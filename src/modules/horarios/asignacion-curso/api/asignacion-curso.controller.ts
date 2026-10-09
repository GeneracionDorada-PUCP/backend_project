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
import { AsignacionCursoService } from '../aplicacion/asignacion-curso.service.js';
import { CreateAsignacionCursoDto } from './dto/create-asignacion-curso.dto.js';
import { UpdateAsignacionCursoDto } from './dto/update-asignacion-curso.dto.js';
import { AsignacionCursoEntity } from '../dominio/asignacion-curso.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('asignacion-curso')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('asignacion-curso')
export class AsignacionCursoController {
  constructor(
    private readonly asignacionCursoService: AsignacionCursoService,
  ) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar una nueva asignación de curso' })
  @ApiResponse({
    status: 201,
    description: 'Asignación de curso creada exitosamente',
    type: AsignacionCursoEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o relación docente-componente no existente',
  })
  @ApiResponse({
    status: 404,
    description: 'Horario no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'El componente ya está asignado en este horario',
  })
  create(
    @Body() dto: CreateAsignacionCursoDto,
  ): Promise<AsignacionCursoEntity> {
    return this.asignacionCursoService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar asignaciones de curso' })
  @ApiQuery({
    name: 'horarioId',
    required: false,
    description: 'Filtrar por ID del horario (UUID)',
  })
  @ApiQuery({
    name: 'docenteId',
    required: false,
    description: 'Filtrar por ID del docente (UUID)',
  })
  @ApiQuery({
    name: 'componenteCurricularId',
    required: false,
    description: 'Filtrar por ID del componente curricular (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de asignaciones de curso',
    type: [AsignacionCursoEntity],
  })
  findAll(
    @Query('horarioId') horarioId?: string,
    @Query('docenteId') docenteId?: string,
    @Query('componenteCurricularId') componenteCurricularId?: string,
  ): Promise<AsignacionCursoEntity[]> {
    return this.asignacionCursoService.findAll({
      horarioId,
      docenteId,
      componenteCurricularId,
    });
  }

  @Get('docente/:docenteId')
  @ApiOperation({ summary: 'Obtener asignaciones correspondientes a un docente' })
  @ApiParam({ name: 'docenteId', description: 'ID del docente (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Lista de asignaciones del docente',
    type: [AsignacionCursoEntity],
  })
  findByDocente(
    @Param('docenteId', ParseUUIDPipe) docenteId: string,
  ): Promise<AsignacionCursoEntity[]> {
    return this.asignacionCursoService.findByDocente(docenteId);
  }

  @Get('componente/:componenteId')
  @ApiOperation({
    summary: 'Obtener asignaciones correspondientes a un componente curricular',
  })
  @ApiParam({
    name: 'componenteId',
    description: 'ID del componente curricular (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de asignaciones del componente',
    type: [AsignacionCursoEntity],
  })
  findByComponente(
    @Param('componenteId', ParseUUIDPipe) componenteId: string,
  ): Promise<AsignacionCursoEntity[]> {
    return this.asignacionCursoService.findByComponente(componenteId);
  }

  @Get('horario/:horarioId')
  @ApiOperation({ summary: 'Obtener asignaciones correspondientes a un horario' })
  @ApiParam({ name: 'horarioId', description: 'ID del horario (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Lista de asignaciones del horario',
    type: [AsignacionCursoEntity],
  })
  findByHorario(
    @Param('horarioId', ParseUUIDPipe) horarioId: string,
  ): Promise<AsignacionCursoEntity[]> {
    return this.asignacionCursoService.findByHorario(horarioId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de una asignación de curso por ID' })
  @ApiParam({ name: 'id', description: 'ID de la asignación (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle de la asignación de curso',
    type: AsignacionCursoEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Asignación no encontrada',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<AsignacionCursoEntity> {
    return this.asignacionCursoService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar una asignación de curso' })
  @ApiParam({ name: 'id', description: 'ID de la asignación (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Asignación actualizada exitosamente',
    type: AsignacionCursoEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos',
  })
  @ApiResponse({
    status: 404,
    description: 'Asignación no encontrada',
  })
  @ApiResponse({
    status: 409,
    description: 'Conflicto: componente ya asignado en este horario',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAsignacionCursoDto,
  ): Promise<AsignacionCursoEntity> {
    return this.asignacionCursoService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar una asignación de curso' })
  @ApiParam({ name: 'id', description: 'ID de la asignación (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Asignación eliminada exitosamente',
    type: AsignacionCursoEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Asignación no encontrada',
  })
  @ApiResponse({
    status: 409,
    description: 'No se puede eliminar: tiene bloques o entregables asociados',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<AsignacionCursoEntity> {
    return this.asignacionCursoService.remove(id);
  }
}
