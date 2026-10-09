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
import { ApoderadosService } from '../aplicacion/apoderados.service.js';
import { CreateApoderadoDto } from './dto/create-apoderado.dto.js';
import { UpdateApoderadoDto } from './dto/update-apoderado.dto.js';
import { ApoderadoEntity } from '../dominio/apoderado.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

/**
 * @description Controlador HTTP para la gestión del recurso apoderados.
 * Protegido globalmente con JwtAuthGuard y RolesGuard.
 * - Lectura (GET): abierta a cualquier usuario autenticado en la plataforma.
 * - Mutaciones (POST, PATCH, DELETE): restringidas a Director y Administrador (RBAC).
 */
@ApiTags('apoderados')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('/apoderados')
export class ApoderadosController {
  constructor(private readonly apoderadosService: ApoderadosService) {}

  /**
   * Registra un nuevo apoderado en el sistema.
   * Restringido a roles de administración institucional (Director, Administrador).
   */
  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Registrar un nuevo apoderado',
    description: 'Crea el registro de persona, apoderado y opcionalmente vincula a un estudiante.',
  })
  @ApiResponse({
    status: 201,
    description: 'Apoderado creado exitosamente',
    type: ApoderadoEntity,
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  create(@Body() createApoderadoDto: CreateApoderadoDto): Promise<ApoderadoEntity> {
    return this.apoderadosService.create(createApoderadoDto);
  }

  /**
   * Obtiene la lista completa de apoderados activos.
   * Accesible a cualquier usuario autenticado.
   */
  @Get()
  @ApiOperation({
    summary: 'Listar todos los apoderados activos',
    description: 'Retorna el listado de apoderados que no han sido eliminados lógicamente.',
  })
  @ApiResponse({
    status: 200,
    description: 'Listado de apoderados obtenido exitosamente',
    type: [ApoderadoEntity],
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  findAll(): Promise<ApoderadoEntity[]> {
    return this.apoderadosService.findAll();
  }

  /**
   * Obtiene el detalle de un apoderado por su ID.
   * Accesible a cualquier usuario autenticado.
   */
  @Get(':id')
  @ApiOperation({
    summary: 'Obtener el detalle de un apoderado por su ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Apoderado encontrado exitosamente',
    type: ApoderadoEntity,
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ApoderadoEntity> {
    return this.apoderadosService.findOne(id);
  }

  /**
   * Actualiza los datos de un apoderado registrado.
   * Restringido a roles administrativos (Director, Administrador).
   */
  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Actualizar los datos de un apoderado',
  })
  @ApiResponse({
    status: 200,
    description: 'Apoderado actualizado exitosamente',
    type: ApoderadoEntity,
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateApoderadoDto: UpdateApoderadoDto,
  ): Promise<ApoderadoEntity> {
    return this.apoderadosService.update(id, updateApoderadoDto);
  }

  /**
   * Elimina lógicamente un apoderado del sistema.
   * Restringido a roles administrativos (Director, Administrador).
   */
  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Eliminar lógicamente un apoderado',
  })
  @ApiResponse({
    status: 200,
    description: 'Apoderado eliminado lógicamente',
  })
  @ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
  @ApiForbiddenResponse({ description: 'No tiene permisos para realizar esta acción' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ message: string }> {
    return this.apoderadosService.remove(id);
  }
}
