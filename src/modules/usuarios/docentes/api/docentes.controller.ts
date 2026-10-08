import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { DocentesService } from '../aplicacion/docentes.service.js';
import { CreateDocenteDto } from './dto/create-docente.dto.js';
import { FilterAsignacionesDocenteDto } from './dto/filter-asignaciones-docente.dto.js';
import { FilterDocenteDto } from './dto/filter-docente.dto.js';
import { FilterTutoriaDocenteDto } from './dto/filter-tutoria-docente.dto.js';
import { UpdateDocenteDto } from './dto/update-docente.dto.js';
import { DocenteAsignacionEntity } from '../dominio/docente-asignacion.entity.js';
import { DocenteTutoriaEntity } from '../dominio/docente-tutoria.entity.js';
import { DocenteEntity } from '../dominio/docente.entity.js';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Controlador HTTP para la gestión integral de docentes, especialidades, tutorías y asignación de cursos
 */
@Controller('/docentes')
@ApiTags('docentes')
export class DocentesController {
  constructor(private readonly docentesService: DocentesService) {}

  /**
   * Registra un nuevo docente de forma integral junto a sus datos personales y especialidades curriculares
   * @param createDocenteDto Datos del docente, persona y especialidades a registrar
   * @returns Entidad con la información completa del docente registrado
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Registrar un nuevo docente de forma integral',
    description:
      'Crea el registro de persona, docente y asigna las especialidades curriculares en una transacción atómica.',
  })
  @ApiCreatedResponse({
    description: 'Docente registrado exitosamente',
    type: DocenteEntity,
  })
  @ApiBadRequestResponse({
    description:
      'Datos de entrada inválidos o componentes curriculares pertenecientes a áreas no vigentes',
  })
  @ApiConflictResponse({
    description: 'El DNI o el código de docente ya se encuentra registrado en el sistema',
  })
  @ApiNotFoundResponse({
    description: 'Uno o más componentes curriculares (especialidades) no existen',
  })
  async create(
    @Body() createDocenteDto: CreateDocenteDto,
  ): Promise<DocenteEntity> {
    return await this.docentesService.create(createDocenteDto);
  }

  /**
   * Obtiene la lista completa de docentes registrados con filtro opcional por estado
   * @param filterDto Filtro opcional por estado de actividad (activo/inactivo)
   * @returns Listado de docentes con información personal y especialidades
   */
  @Get()
  @ApiOperation({
    summary: 'Listar docentes registrados',
    description:
      'Retorna la lista de docentes con sus datos personales y especialidades asociadas, opcionalmente filtrada por estado de actividad.',
  })
  @ApiOkResponse({
    description: 'Listado de docentes obtenido exitosamente',
    type: [DocenteEntity],
  })
  async findAll(
    @Query() filterDto: FilterDocenteDto,
  ): Promise<DocenteEntity[]> {
    return await this.docentesService.findAll(filterDto);
  }

  /**
   * Obtiene la información detallada de un docente específico por su ID
   * @param id Identificador UUID del docente
   * @returns Entidad del docente consultado
   */
  @Get(':id')
  @ApiOperation({
    summary: 'Obtener el detalle integral de un docente por su ID',
    description: 'Retorna el detalle del docente, datos personales y especialidades curriculares asignadas.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador único (UUID) del docente',
    example: 'd9b2f3a4-1234-5678-9abc-def012345678',
  })
  @ApiOkResponse({
    description: 'Docente encontrado exitosamente',
    type: DocenteEntity,
  })
  @ApiNotFoundResponse({
    description: 'Docente no encontrado',
  })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DocenteEntity> {
    return await this.docentesService.findOne(id);
  }

  /**
   * Obtiene las tutorías asignadas al docente
   * @param id Identificador UUID del docente
   * @param query Filtros opcionales por año escolar
   * @returns Lista de secciones donde el docente ejerce tutoría
   */
  @Get(':id/tutorias')
  @ApiOperation({
    summary: 'Consultar tutorías asignadas al docente',
    description: 'Retorna las secciones donde el docente es tutor, con filtro opcional por año escolar.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador único (UUID) del docente',
    example: 'd9b2f3a4-1234-5678-9abc-def012345678',
  })
  @ApiOkResponse({
    description: 'Listado de tutorías obtenido exitosamente',
    type: [DocenteTutoriaEntity],
  })
  @ApiNotFoundResponse({
    description: 'Docente no encontrado',
  })
  async findTutorias(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: FilterTutoriaDocenteDto,
  ): Promise<DocenteTutoriaEntity[]> {
    return await this.docentesService.findTutorias(id, query);
  }

  /**
   * Obtiene la carga lectiva / cursos asignados al docente
   * @param id Identificador UUID del docente
   * @param query Filtros opcionales por año escolar y/o periodo académico
   * @returns Lista de asignaciones de cursos del docente
   */
  @Get(':id/asignaciones')
  @ApiOperation({
    summary: 'Consultar asignación de cursos / carga lectiva del docente',
    description:
      'Retorna las materias, secciones y horarios asignados al docente, con filtros por año escolar y periodo académico.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador único (UUID) del docente',
    example: 'd9b2f3a4-1234-5678-9abc-def012345678',
  })
  @ApiOkResponse({
    description: 'Listado de asignaciones de cursos obtenido exitosamente',
    type: [DocenteAsignacionEntity],
  })
  @ApiNotFoundResponse({
    description: 'Docente no encontrado',
  })
  async findAsignaciones(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: FilterAsignacionesDocenteDto,
  ): Promise<DocenteAsignacionEntity[]> {
    return await this.docentesService.findAsignaciones(id, query);
  }

  /**
   * Actualiza los datos personales, laborales o especialidades de un docente
   * @param id Identificador UUID del docente
   * @param updateDocenteDto Datos parciales a actualizar
   * @returns Entidad actualizada del docente
   */
  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar la información de un docente',
    description:
      'Permite actualizar datos personales, código docente, fecha de ingreso, estado y especialidades.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador único (UUID) del docente',
    example: 'd9b2f3a4-1234-5678-9abc-def012345678',
  })
  @ApiOkResponse({
    description: 'Docente actualizado exitosamente',
    type: DocenteEntity,
  })
  @ApiNotFoundResponse({
    description: 'Docente o componentes curriculares no encontrados',
  })
  @ApiConflictResponse({
    description: 'El nuevo DNI o código docente ya pertenece a otro registro',
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateDocenteDto: UpdateDocenteDto,
  ): Promise<DocenteEntity> {
    return await this.docentesService.update(id, updateDocenteDto);
  }

  /**
   * Desactiva lógicamente a un docente en el sistema (activo = false)
   * @param id Identificador UUID del docente
   * @returns Mensaje de confirmación
   */
  @Delete(':id')
  @ApiOperation({
    summary: 'Desactivar un docente',
    description: 'Aplica una desactivación lógica estableciendo el campo activo en false.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador único (UUID) del docente',
    example: 'd9b2f3a4-1234-5678-9abc-def012345678',
  })
  @ApiOkResponse({
    description: 'Docente desactivado correctamente',
    schema: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          example: 'Docente desactivado correctamente',
        },
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Docente no encontrado',
  })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ message: string }> {
    return await this.docentesService.remove(id);
  }
}


