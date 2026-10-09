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
import { CompetenciaService } from '../aplicacion/competencia.service.js';
import { CreateCompetenciaDto } from './dto/create-competencia.dto.js';
import { UpdateCompetenciaDto } from './dto/update-competencia.dto.js';
import { CompetenciaEntity } from '../dominio/competencia.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('competencia')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('competencia')
export class CompetenciaController {
  constructor(private readonly competenciaService: CompetenciaService) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar una nueva competencia curricular' })
  @ApiResponse({
    status: 201,
    description: 'Competencia curricular creada exitosamente',
    type: CompetenciaEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o área curricular inexistente',
  })
  create(@Body() dto: CreateCompetenciaDto): Promise<CompetenciaEntity> {
    return this.competenciaService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar competencias curriculares activas' })
  @ApiQuery({
    name: 'areaCurricularId',
    required: false,
    description: 'Filtrar por ID del área curricular (UUID)',
  })
  @ApiQuery({
    name: 'ciclo',
    required: false,
    description: 'Filtrar por ciclo formativo (ej. "VI", "VII")',
  })
  @ApiQuery({
    name: 'buscar',
    required: false,
    description: 'Búsqueda por nombre o descripción',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de competencias curriculares',
    type: [CompetenciaEntity],
  })
  findAll(
    @Query('areaCurricularId') areaCurricularId?: string,
    @Query('ciclo') ciclo?: string,
    @Query('buscar') buscar?: string,
  ): Promise<CompetenciaEntity[]> {
    return this.competenciaService.findAll({
      areaCurricularId,
      ciclo,
      buscar,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de una competencia por ID' })
  @ApiParam({ name: 'id', description: 'ID de la competencia (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle de la competencia',
    type: CompetenciaEntity,
  })
  @ApiResponse({ status: 404, description: 'Competencia no encontrada' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<CompetenciaEntity> {
    return this.competenciaService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar una competencia curricular' })
  @ApiParam({ name: 'id', description: 'ID de la competencia (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Competencia actualizada exitosamente',
    type: CompetenciaEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o área curricular inexistente',
  })
  @ApiResponse({ status: 404, description: 'Competencia no encontrada' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompetenciaDto,
  ): Promise<CompetenciaEntity> {
    return this.competenciaService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar (borrado lógico) una competencia curricular' })
  @ApiParam({ name: 'id', description: 'ID de la competencia (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Competencia eliminada exitosamente',
    type: CompetenciaEntity,
  })
  @ApiResponse({ status: 404, description: 'Competencia no encontrada' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<CompetenciaEntity> {
    return this.competenciaService.remove(id);
  }
}
