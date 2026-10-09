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
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { CompetenciaService } from '../aplicacion/competencia.service.js';
import { CreateCompetenciaDto } from './dto/create-competencia.dto.js';
import { UpdateCompetenciaDto } from './dto/update-competencia.dto.js';
import { CompetenciaEntity } from '../dominio/competencia.entity.js';

@ApiTags('competencia')
@Controller('competencia')
export class CompetenciaController {
  constructor(private readonly competenciaService: CompetenciaService) {}

  @Post()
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
