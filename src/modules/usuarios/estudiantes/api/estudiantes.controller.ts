import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { EstudiantesService } from '../aplicacion/estudiantes.service.js';
import { CreateEstudianteDto } from './dto/create-estudiante.dto.js';
import { UpdateEstudianteDto } from './dto/update-estudiante.dto.js';
import { EstudianteEntity } from '../dominio/estudiante.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

/**
 * @description Controlador HTTP para la gestión del recurso estudiantes.
 * Protegido globalmente con JwtAuthGuard y RolesGuard.
 * - Lectura (GET): abierta a cualquier usuario autenticado en la plataforma.
 * - Mutaciones (POST, PATCH, DELETE): restringidas a Director y Administrador (RBAC).
 */
@ApiTags('estudiantes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('/estudiantes')
export class EstudiantesController {
  constructor(private readonly estudiantesService: EstudiantesService) {}

  /**
   * Registra un nuevo estudiante en el sistema.
   * Restringido a roles con facultades de matrícula y registro (Director, Administrador).
   */
  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Registrar un nuevo estudiante de forma integral',
    description: 'Crea el registro de persona, estudiante y opcionalmente asocia el apoderado en una transacción atómica.',
  })
  @ApiResponse({
    status: 201,
    description: 'Estudiante creado exitosamente',
    type: EstudianteEntity,
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  create(@Body() createEstudianteDto: CreateEstudianteDto): Promise<EstudianteEntity> {
    return this.estudiantesService.create(createEstudianteDto);
  }

  /**
   * Obtiene la lista completa de estudiantes activos.
   * Accesible a cualquier usuario autenticado.
   */
  @Get()
  @ApiOperation({
    summary: 'Listar todos los estudiantes activos',
    description: 'Retorna el listado de estudiantes que no han sido eliminados lógicamente.',
  })
  @ApiResponse({
    status: 200,
    description: 'Listado de estudiantes obtenido exitosamente',
    type: [EstudianteEntity],
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  findAll(): Promise<EstudianteEntity[]> {
    return this.estudiantesService.findAll();
  }

  /**
   * Obtiene el detalle de un estudiante por su ID.
   * Accesible a cualquier usuario autenticado.
   */
  @Get(':id')
  @ApiOperation({
    summary: 'Obtener el detalle de un estudiante por su ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Estudiante encontrado exitosamente',
    type: EstudianteEntity,
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<EstudianteEntity> {
    return this.estudiantesService.findOne(id);
  }

  /**
   * Actualiza la información personal o académica de un estudiante.
   * Restringido a roles administrativos (Director, Administrador).
   */
  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Actualizar la información de un estudiante',
  })
  @ApiResponse({
    status: 200,
    description: 'Estudiante actualizado exitosamente',
    type: EstudianteEntity,
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateEstudianteDto: UpdateEstudianteDto,
  ): Promise<EstudianteEntity> {
    return this.estudiantesService.update(id, updateEstudianteDto);
  }

  /**
   * Elimina lógicamente un estudiante del sistema.
   * Restringido a roles administrativos (Director, Administrador).
   */
  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Eliminar lógicamente un estudiante',
  })
  @ApiResponse({
    status: 200,
    description: 'Estudiante eliminado lógicamente',
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ message: string }> {
    return this.estudiantesService.remove(id);
  }
}
