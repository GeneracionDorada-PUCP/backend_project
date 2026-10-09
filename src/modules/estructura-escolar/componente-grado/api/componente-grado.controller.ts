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
import { ComponenteGradoService } from '../aplicacion/componente-grado.service.js';
import { CreateComponenteGradoDto } from './dto/create-componente-grado.dto.js';
import { UpdateComponenteGradoDto } from './dto/update-componente-grado.dto.js';
import { ComponenteGradoEntity } from '../dominio/componente-grado.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('componente-grado')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('componente-grado')
export class ComponenteGradoController {
  constructor(
    private readonly componenteGradoService: ComponenteGradoService,
  ) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Asociar un componente curricular a un grado escolar',
  })
  @ApiResponse({
    status: 201,
    description: 'Asociación componente-grado creada exitosamente',
    type: ComponenteGradoEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o IDs faltantes',
  })
  @ApiResponse({
    status: 404,
    description: 'Componente curricular o grado escolar no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'La asociación componente curricular ↔ grado ya existe',
  })
  create(
    @Body() dto: CreateComponenteGradoDto,
  ): Promise<ComponenteGradoEntity> {
    return this.componenteGradoService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar asociaciones componente-grado' })
  @ApiQuery({
    name: 'componenteCurricularId',
    required: false,
    description: 'Filtrar por ID del componente curricular (UUID)',
  })
  @ApiQuery({
    name: 'gradoId',
    required: false,
    description: 'Filtrar por ID del grado escolar (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de asociaciones componente-grado',
    type: [ComponenteGradoEntity],
  })
  findAll(
    @Query('componenteCurricularId') componenteCurricularId?: string,
    @Query('gradoId') gradoId?: string,
  ): Promise<ComponenteGradoEntity[]> {
    return this.componenteGradoService.findAll({
      componenteCurricularId,
      gradoId,
    });
  }

  @Get('grado/:gradoId')
  @ApiOperation({
    summary: 'Obtener componentes curriculares asociados a un grado escolar',
  })
  @ApiParam({
    name: 'gradoId',
    description: 'ID del grado escolar (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de componentes curriculares asociados al grado',
    type: [ComponenteGradoEntity],
  })
  findByGrado(
    @Param('gradoId', ParseUUIDPipe) gradoId: string,
  ): Promise<ComponenteGradoEntity[]> {
    return this.componenteGradoService.findByGrado(gradoId);
  }

  @Get('componente/:componenteId')
  @ApiOperation({
    summary: 'Obtener grados escolares asociados a un componente curricular',
  })
  @ApiParam({
    name: 'componenteId',
    description: 'ID del componente curricular (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de grados escolares asociados al componente',
    type: [ComponenteGradoEntity],
  })
  findByComponente(
    @Param('componenteId', ParseUUIDPipe) componenteId: string,
  ): Promise<ComponenteGradoEntity[]> {
    return this.componenteGradoService.findByComponente(componenteId);
  }

  @Get(':componenteCurricularId/:gradoId')
  @ApiOperation({
    summary:
      'Obtener detalle de una asociación componente-grado por clave compuesta',
  })
  @ApiParam({
    name: 'componenteCurricularId',
    description: 'ID del componente curricular (UUID)',
  })
  @ApiParam({
    name: 'gradoId',
    description: 'ID del grado escolar (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Detalle de la asociación componente-grado',
    type: ComponenteGradoEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Asociación componente-grado no encontrada',
  })
  findOne(
    @Param('componenteCurricularId', ParseUUIDPipe)
    componenteCurricularId: string,
    @Param('gradoId', ParseUUIDPipe) gradoId: string,
  ): Promise<ComponenteGradoEntity> {
    return this.componenteGradoService.findOne(
      componenteCurricularId,
      gradoId,
    );
  }

  @Patch(':componenteCurricularId/:gradoId')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary:
      'Actualizar/reasociar una relación componente curricular ↔ grado escolar',
  })
  @ApiParam({
    name: 'componenteCurricularId',
    description: 'ID actual del componente curricular (UUID)',
  })
  @ApiParam({
    name: 'gradoId',
    description: 'ID actual del grado escolar (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Asociación actualizada exitosamente',
    type: ComponenteGradoEntity,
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
    @Param('componenteCurricularId', ParseUUIDPipe)
    componenteCurricularId: string,
    @Param('gradoId', ParseUUIDPipe) gradoId: string,
    @Body() dto: UpdateComponenteGradoDto,
  ): Promise<ComponenteGradoEntity> {
    return this.componenteGradoService.update(
      componenteCurricularId,
      gradoId,
      dto,
    );
  }

  @Delete(':componenteCurricularId/:gradoId')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary:
      'Desasociar/eliminar una relación componente curricular ↔ grado escolar',
  })
  @ApiParam({
    name: 'componenteCurricularId',
    description: 'ID del componente curricular (UUID)',
  })
  @ApiParam({
    name: 'gradoId',
    description: 'ID del grado escolar (UUID)',
  })
  @ApiResponse({
    status: 200,
    description: 'Asociación componente-grado eliminada exitosamente',
    type: ComponenteGradoEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Asociación componente-grado no encontrada',
  })
  remove(
    @Param('componenteCurricularId', ParseUUIDPipe)
    componenteCurricularId: string,
    @Param('gradoId', ParseUUIDPipe) gradoId: string,
  ): Promise<ComponenteGradoEntity> {
    return this.componenteGradoService.remove(
      componenteCurricularId,
      gradoId,
    );
  }
}
