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
import { AreaCurricularService } from '../aplicacion/area-curricular.service.js';
import { CreateAreaCurricularDto } from './dto/create-area-curricular.dto.js';
import { UpdateAreaCurricularDto } from './dto/update-area-curricular.dto.js';
import { AreaCurricularEntity } from '../dominio/area-curricular.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('area-curricular')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('area-curricular')
export class AreaCurricularController {
  constructor(
    private readonly areaCurricularService: AreaCurricularService,
  ) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar una nueva área curricular' })
  @ApiResponse({
    status: 201,
    description: 'Área curricular creada exitosamente',
    type: AreaCurricularEntity,
  })
  create(@Body() dto: CreateAreaCurricularDto): Promise<AreaCurricularEntity> {
    return this.areaCurricularService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar áreas curriculares activas' })
  @ApiQuery({
    name: 'buscar',
    required: false,
    description: 'Búsqueda por nombre o descripción',
  })
  @ApiQuery({
    name: 'vigencia',
    required: false,
    type: Boolean,
    description: 'Filtrar por vigencia del área curricular',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de áreas curriculares',
    type: [AreaCurricularEntity],
  })
  findAll(
    @Query('buscar') buscar?: string,
    @Query('vigencia') vigencia?: string,
  ): Promise<AreaCurricularEntity[]> {
    const vigenciaBool =
      vigencia !== undefined ? vigencia === 'true' || vigencia === '1' : undefined;
    return this.areaCurricularService.findAll({
      buscar,
      vigencia: vigenciaBool,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de un área curricular por ID' })
  @ApiParam({ name: 'id', description: 'ID del área curricular (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle del área curricular',
    type: AreaCurricularEntity,
  })
  @ApiResponse({ status: 404, description: 'Área curricular no encontrada' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<AreaCurricularEntity> {
    return this.areaCurricularService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar un área curricular' })
  @ApiParam({ name: 'id', description: 'ID del área curricular (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Área curricular actualizada exitosamente',
    type: AreaCurricularEntity,
  })
  @ApiResponse({ status: 404, description: 'Área curricular no encontrada' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAreaCurricularDto,
  ): Promise<AreaCurricularEntity> {
    return this.areaCurricularService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar (borrado lógico) un área curricular' })
  @ApiParam({ name: 'id', description: 'ID del área curricular (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Área curricular eliminada exitosamente',
    type: AreaCurricularEntity,
  })
  @ApiResponse({ status: 404, description: 'Área curricular no encontrada' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<AreaCurricularEntity> {
    return this.areaCurricularService.remove(id);
  }
}
