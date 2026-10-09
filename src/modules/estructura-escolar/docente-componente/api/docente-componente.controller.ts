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
import { DocenteComponenteService } from '../aplicacion/docente-componente.service.js';
import { CreateDocenteComponenteDto } from './dto/create-docente-componente.dto.js';
import { UpdateDocenteComponenteDto } from './dto/update-docente-componente.dto.js';
import { DocenteComponenteEntity } from '../dominio/docente-componente.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('docente-componente')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('docente-componente')
export class DocenteComponenteController {
  constructor(
    private readonly docenteComponenteService: DocenteComponenteService,
  ) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Asociar un docente a un componente curricular',
  })
  @ApiResponse({
    status: 201,
    description: 'Asociación docente-componente creada exitosamente',
    type: DocenteComponenteEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o IDs faltantes',
  })
  @ApiResponse({
    status: 404,
    description: 'Docente o componente curricular no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'La asociación docente ↔ componente curricular ya existe',
  })
  create(
    @Body() dto: CreateDocenteComponenteDto,
  ): Promise<DocenteComponenteEntity> {
    return this.docenteComponenteService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar asociaciones docente-componente' })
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
    description: 'Lista de asociaciones docente-componente',
    type: [DocenteComponenteEntity],
  })
  findAll(
    @Query('docenteId') docenteId?: string,
    @Query('componenteCurricularId') componenteCurricularId?: string,
  ): Promise<DocenteComponenteEntity[]> {
    return this.docenteComponenteService.findAll({
      docenteId,
      componenteCurricularId,
    });
  }

  @Get('docente/:docenteId')
  @ApiOperation({
    summary: 'Obtener componentes curriculares asignados a un docente',
  })
  @ApiParam({
    name: 'docenteId',
    description: 'ID del docente (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de componentes asignados al docente',
    type: [DocenteComponenteEntity],
  })
  findByDocente(
    @Param('docenteId', ParseUUIDPipe) docenteId: string,
  ): Promise<DocenteComponenteEntity[]> {
    return this.docenteComponenteService.findByDocente(docenteId);
  }

  @Get('componente/:componenteCurricularId')
  @ApiOperation({
    summary: 'Obtener docentes asignados a un componente curricular',
  })
  @ApiParam({
    name: 'componenteCurricularId',
    description: 'ID del componente curricular (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de docentes asignados al componente',
    type: [DocenteComponenteEntity],
  })
  findByComponente(
    @Param('componenteCurricularId', ParseUUIDPipe)
    componenteCurricularId: string,
  ): Promise<DocenteComponenteEntity[]> {
    return this.docenteComponenteService.findByComponente(
      componenteCurricularId,
    );
  }

  @Get(':docenteId/:componenteCurricularId')
  @ApiOperation({
    summary:
      'Obtener detalle de una asociación docente-componente por clave compuesta',
  })
  @ApiParam({
    name: 'docenteId',
    description: 'ID del docente (UUID)',
  })
  @ApiParam({
    name: 'componenteCurricularId',
    description: 'ID del componente curricular (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Detalle de la asociación docente-componente',
    type: DocenteComponenteEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Asociación docente-componente no encontrada',
  })
  findOne(
    @Param('docenteId', ParseUUIDPipe) docenteId: string,
    @Param('componenteCurricularId', ParseUUIDPipe)
    componenteCurricularId: string,
  ): Promise<DocenteComponenteEntity> {
    return this.docenteComponenteService.findOne(
      docenteId,
      componenteCurricularId,
    );
  }

  @Patch(':docenteId/:componenteCurricularId')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary:
      'Actualizar/reasociar una relación docente ↔ componente curricular',
  })
  @ApiParam({
    name: 'docenteId',
    description: 'ID actual del docente (UUID)',
  })
  @ApiParam({
    name: 'componenteCurricularId',
    description: 'ID actual del componente curricular (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Asociación actualizada exitosamente',
    type: DocenteComponenteEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos',
  })
  @ApiResponse({
    status: 404,
    description: 'Asociación o nueva entidad no encontrada',
  })
  update(
    @Param('docenteId', ParseUUIDPipe) docenteId: string,
    @Param('componenteCurricularId', ParseUUIDPipe)
    componenteCurricularId: string,
    @Body() dto: UpdateDocenteComponenteDto,
  ): Promise<DocenteComponenteEntity> {
    return this.docenteComponenteService.update(
      docenteId,
      componenteCurricularId,
      dto,
    );
  }

  @Delete(':docenteId/:componenteCurricularId')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary:
      'Desasociar/eliminar una relación docente ↔ componente curricular',
  })
  @ApiParam({
    name: 'docenteId',
    description: 'ID del docente (UUID)',
  })
  @ApiParam({
    name: 'componenteCurricularId',
    description: 'ID del componente curricular (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Asociación docente-componente eliminada exitosamente',
    type: DocenteComponenteEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Asociación docente-componente no encontrada',
  })
  remove(
    @Param('docenteId', ParseUUIDPipe) docenteId: string,
    @Param('componenteCurricularId', ParseUUIDPipe)
    componenteCurricularId: string,
  ): Promise<DocenteComponenteEntity> {
    return this.docenteComponenteService.remove(
      docenteId,
      componenteCurricularId,
    );
  }
}
