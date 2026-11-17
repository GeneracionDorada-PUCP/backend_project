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
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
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
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';

/**
 * Los datos de la cuenta del docente solo viajan a quien los administra: los roles, al Administrador; el
 * estado de la cuenta, al Administrador y al Director.
 */
function datosDeCuentaSegunRol(
  docente: DocenteEntity,
  rolesSesion: string[] | undefined,
): DocenteEntity {
  if (!rolesSesion?.includes(Rol.ADMINISTRADOR)) {
    delete docente.roles;
  }
  if (!rolesSesion?.some((rol) => rol === Rol.ADMINISTRADOR || rol === Rol.DIRECTOR)) {
    delete docente.estadoCuenta;
  }
  return docente;
}

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Controlador HTTP para la gestión integral de docentes, especialidades, tutorías y asignación de cursos.
 * Protegido globalmente con JwtAuthGuard y RolesGuard.
 * - Lectura (GET): abierta a cualquier usuario autenticado en la plataforma.
 * - Mutaciones (POST, PATCH, DELETE): restringidas a Director y Administrador (RBAC).
 */
@ApiTags('docentes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('/docentes')
export class DocentesController {
  constructor(private readonly docentesService: DocentesService) {}

  /**
   * Registra un nuevo docente de forma integral junto a sus datos personales y especialidades curriculares.
   * Restringido a roles con facultades de contratación y gestión de personal (Director, Administrador).
   */
  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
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
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  async create(
    @Body() createDocenteDto: CreateDocenteDto,
    @CurrentUser('roles') rolesSesion?: string[],
  ): Promise<DocenteEntity> {
    return datosDeCuentaSegunRol(await this.docentesService.create(createDocenteDto), rolesSesion);
  }

  /**
   * Obtiene la lista completa de docentes registrados con filtro opcional por estado.
   * Accesible a cualquier usuario autenticado (consulta de directorio docente).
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
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  async findAll(
    @Query() filterDto: FilterDocenteDto,
    @CurrentUser('roles') rolesSesion?: string[],
  ): Promise<DocenteEntity[]> {
    const docentes = await this.docentesService.findAll(filterDto);
    return docentes.map((docente) => datosDeCuentaSegunRol(docente, rolesSesion));
  }

  /**
   * Obtiene la información detallada de un docente específico por su ID.
   * Accesible a cualquier usuario autenticado.
   */
  @Get(':id')
  @ApiOperation({
    summary: 'Obtener el detalle integral de un docente por su ID',
    description:
      'Retorna el detalle del docente, datos personales y especialidades curriculares asignadas.',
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
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('roles') rolesSesion?: string[],
  ): Promise<DocenteEntity> {
    return datosDeCuentaSegunRol(await this.docentesService.findOne(id), rolesSesion);
  }

  /**
   * Obtiene las tutorías asignadas al docente.
   * Accesible a cualquier usuario autenticado.
   */
  @Get(':id/tutorias')
  @ApiOperation({
    summary: 'Consultar tutorías asignadas al docente',
    description:
      'Retorna las secciones donde el docente es tutor, con filtro opcional por año escolar.',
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
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  async findTutorias(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: FilterTutoriaDocenteDto,
  ): Promise<DocenteTutoriaEntity[]> {
    return await this.docentesService.findTutorias(id, query);
  }

  /**
   * Obtiene la carga lectiva / cursos asignados al docente autenticado en sesión actual
   * @param cuentaUsuarioId Identificador de la cuenta del usuario en sesión
   * @param query Filtros opcionales por año escolar o periodo académico
   * @returns Listado de cursos asignados al docente en sesión
   */
  @Get('me/asignaciones')
  @Roles(Rol.DOCENTE)
  @ApiOperation({
    summary: 'Consultar asignación de cursos del docente autenticado',
    description:
      'Retorna las materias, secciones y horarios asignados al docente en sesión actual.',
  })
  @ApiOkResponse({
    description: 'Listado de asignaciones del docente autenticado obtenido exitosamente',
    type: [DocenteAsignacionEntity],
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  async findMisAsignaciones(
    @CurrentUser('id') cuentaUsuarioId: string,
    @Query() query: FilterAsignacionesDocenteDto,
  ): Promise<DocenteAsignacionEntity[]> {
    return await this.docentesService.findMisAsignaciones(cuentaUsuarioId, query);
  }

  /**
   * Obtiene el detalle de una asignación específica del docente en sesión actual
   * @param cuentaUsuarioId Identificador de la cuenta del docente en sesión
   * @param asignacionId Identificador único (UUID) de la asignación de curso
   * @returns Detalle de la asignación de curso del docente
   */
  @Get('me/asignaciones/:asignacionId')
  @Roles(Rol.DOCENTE)
  @ApiOperation({
    summary: 'Consultar detalle de una asignación del docente autenticado',
    description:
      'Retorna el detalle completo de un curso y sección asignados al docente autenticado.',
  })
  @ApiParam({
    name: 'asignacionId',
    description: 'Identificador único (UUID) de la asignación de curso',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiOkResponse({
    description: 'Detalle de la asignación obtenido exitosamente',
    type: DocenteAsignacionEntity,
  })
  @ApiNotFoundResponse({
    description: 'Asignación no encontrada o no pertenece al docente',
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  async findMiAsignacionPorId(
    @CurrentUser('id') cuentaUsuarioId: string,
    @Param('asignacionId', ParseUUIDPipe) asignacionId: string,
  ): Promise<DocenteAsignacionEntity> {
    return await this.docentesService.findMiAsignacionPorId(cuentaUsuarioId, asignacionId);
  }

  /**
   * Obtiene la carga lectiva / cursos asignados al docente.
   * Accesible a cualquier usuario autenticado.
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
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  async findAsignaciones(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: FilterAsignacionesDocenteDto,
  ): Promise<DocenteAsignacionEntity[]> {
    return await this.docentesService.findAsignaciones(id, query);
  }

  /**
   * Actualiza los datos personales, laborales o especialidades de un docente.
   * Restringido a roles administrativos (Director, Administrador).
   */
  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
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
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateDocenteDto: UpdateDocenteDto,
    @CurrentUser('roles') rolesSesion?: string[],
  ): Promise<DocenteEntity> {
    return datosDeCuentaSegunRol(
      await this.docentesService.update(id, updateDocenteDto),
      rolesSesion,
    );
  }

  /**
   * Desactiva lógicamente a un docente en el sistema (activo = false).
   * Restringido a roles administrativos (Director, Administrador).
   */
  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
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
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ message: string }> {
    return await this.docentesService.remove(id);
  }
}
