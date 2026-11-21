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
import { EntregablesService } from '../aplicacion/entregables.service.js';
import { CreateEntregableDto } from './dto/create-entregable.dto.js';
import { UpdateEntregableDto } from './dto/update-entregable.dto.js';
import { ReponderarEntregablesDto } from './dto/reponderar-entregables.dto.js';
import { ConsultarCoberturaDto } from './dto/consultar-cobertura.dto.js';
import { CoberturaEntregablesService } from '../aplicacion/cobertura-entregables.service.js';
import { EntregableEntity } from '../dominio/entregable.entity.js';
import { CompetenciaEntity } from '../../../estructura-escolar/competencias/dominio/competencia.entity.js';
import { ResumenPonderacionEntity } from '../dominio/resumen-ponderacion.entity.js';
import { estado_entregable } from '../dominio/entregable.types.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';

/**
 * @fileoverview Controlador HTTP para la gestión de entregables académicos.
 * @author Franklin Muñoz Palomino / Generación Dorada
 * @date 02/10/2026
 * @description Expone los endpoints REST para registrar, consultar, actualizar y eliminar lógicamente entregables en jerarquía.
 */
@ApiTags('entregable')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('entregable')
export class EntregablesController {
  constructor(
    private readonly entregableService: EntregablesService,
    private readonly coberturaService: CoberturaEntregablesService,
  ) {}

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
    status: 403,
    description: 'El docente no tiene permisos sobre la asignación del curso',
  })
  @ApiResponse({
    status: 404,
    description: 'Asignación, periodo, competencia o entregable padre no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'El entregable padre no está en estado BORRADOR o no admite sub-entregables',
  })
  async create(
    @Body() dto: CreateEntregableDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<EntregableEntity> {
    return await this.entregableService.create(dto, usuario?.id, usuario?.roles);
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
    name: 'soloPadres',
    required: false,
    type: Boolean,
    description: 'Filtrar solo entregables principales / padre (sin entregablePadreId)',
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
  async findAll(
    @Query('asignacionCursoId') asignacionCursoId?: string,
    @Query('periodoAcademicoId') periodoAcademicoId?: string,
    @Query('competenciaId') competenciaId?: string,
    @Query('entregablePadreId') entregablePadreId?: string,
    @Query('soloPadres') soloPadres?: string | boolean,
    @Query('estado') estado?: estado_entregable,
    @Query('buscar') buscar?: string,
  ): Promise<EntregableEntity[]> {
    const esSoloPadres = soloPadres === 'true' || soloPadres === true;
    return await this.entregableService.findAll({
      asignacionCursoId,
      periodoAcademicoId,
      competenciaId,
      entregablePadreId,
      soloPadres: esSoloPadres,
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
  async findByAsignacionCurso(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
  ): Promise<EntregableEntity[]> {
    return await this.entregableService.findByAsignacionCurso(asignacionCursoId);
  }

  @Get('asignacion/:asignacionCursoId/competencias')
  @ApiOperation({
    summary: 'Listar competencias curriculares correspondientes a la asignación de curso',
    description:
      'Retorna la lista de competencias del área curricular del componente correspondiente a la asignación de curso.',
  })
  @ApiParam({
    name: 'asignacionCursoId',
    description: 'ID de la asignación de curso (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de competencias del área curricular obtenida exitosamente',
    type: [CompetenciaEntity],
  })
  @ApiResponse({
    status: 404,
    description: 'Asignación de curso no encontrada',
  })
  async listarCompetenciasPorAsignacion(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
  ): Promise<CompetenciaEntity[]> {
    return await this.entregableService.listarCompetenciasPorAsignacion(asignacionCursoId);
  }

  @Get('asignacion/:asignacionCursoId/periodo/:periodoAcademicoId/resumen')
  @ApiOperation({
    summary: 'Obtener resumen de ponderaciones y fórmula matemática de un curso y periodo',
    description:
      'Calcula la suma de pesos, porcentajes relativos por entregable y la expresión matemática de calificación.',
  })
  @ApiParam({
    name: 'asignacionCursoId',
    description: 'ID de la asignación de curso (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiParam({
    name: 'periodoAcademicoId',
    description: 'ID del periodo académico / bimestre (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiResponse({
    status: 200,
    description: 'Resumen de ponderación y fórmula calculado exitosamente',
    type: ResumenPonderacionEntity,
  })
  async getResumenPonderacion(
    @Param('asignacionCursoId', ParseUUIDPipe) asignacionCursoId: string,
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
  ): Promise<ResumenPonderacionEntity> {
    return await this.entregableService.getResumenPonderacion(
      asignacionCursoId,
      periodoAcademicoId,
    );
  }

  @Get('cobertura')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE)
  @ApiOperation({
    summary: 'Consultar cobertura de hojas evaluables por competencias exigibles en un bimestre',
    description:
      'Indica, para una asignación y periodo académico, qué competencias exigibles tienen hojas evaluables y cuáles faltan, resolviendo herencia y fechas verificables.',
  })
  @ApiResponse({
    status: 200,
    description: 'Reporte de cobertura de competencias y hojas evaluables',
  })
  @ApiResponse({
    status: 400,
    description: 'El periodo no pertenece al año de la asignación o parámetros inválidos',
  })
  @ApiResponse({
    status: 404,
    description: 'Asignación o periodo académico no encontrado',
  })
  async consultarCobertura(@Query() dto: ConsultarCoberturaDto) {
    return await this.coberturaService.consultarCobertura(dto);
  }

  @Get('advertencias-cobertura-minima')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE)
  @ApiOperation({ summary: 'Consultar advertencias de cobertura mínima anual por competencia' })
  async consultarAdvertenciasCoberturaMinima(@Query() dto: ConsultarCoberturaDto) {
    return await this.entregableService.advertenciasCoberturaMinima(
      dto.asignacionCursoId,
      dto.periodoAcademicoId,
    );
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
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<EntregableEntity> {
    return await this.entregableService.findOne(id);
  }

  @Patch('reponderar')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE)
  @ApiOperation({
    summary: 'Reponderar entregables en lote y recalibrar fórmula',
    description:
      'Actualiza atómicamente los pesos de una lista de entregables mediante una transacción y retorna el resumen y la fórmula matemática recalculada.',
  })
  @ApiResponse({
    status: 200,
    description: 'Ponderaciones actualizadas y fórmula recalculada exitosamente',
    type: ResumenPonderacionEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Pesos fuera de rango o entregables no pertenecen al curso/periodo',
  })
  @ApiResponse({
    status: 403,
    description: 'El docente no tiene permisos sobre la asignación del curso',
  })
  async reponderar(
    @Body() dto: ReponderarEntregablesDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ResumenPonderacionEntity> {
    return await this.entregableService.reponderar(dto, usuario?.id, usuario?.roles);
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
    status: 403,
    description: 'El docente no tiene permisos sobre la asignación del curso',
  })
  @ApiResponse({
    status: 404,
    description: 'Entregable no encontrado',
  })
  @ApiResponse({
    status: 409,
    description:
      'Conflicto por estado publicado/cerrado, periodo cerrado o condiciones de publicación no cumplidas',
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEntregableDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<EntregableEntity> {
    return await this.entregableService.update(id, dto, usuario?.id, usuario?.roles);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE)
  @ApiOperation({ summary: 'Eliminar lógicamente un entregable académico' })
  @ApiParam({ name: 'id', description: 'ID del entregable (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Entregable eliminado lógicamente exitosamente',
    type: EntregableEntity,
  })
  @ApiResponse({
    status: 403,
    description: 'El docente no tiene permisos sobre la asignación del curso',
  })
  @ApiResponse({
    status: 404,
    description: 'Entregable no encontrado',
  })
  @ApiResponse({
    status: 409,
    description:
      'No se puede eliminar: el entregable no está en BORRADOR o existen evidencias o sub-entregables vinculados',
  })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<EntregableEntity> {
    return await this.entregableService.remove(id, usuario?.id, usuario?.roles);
  }
}
