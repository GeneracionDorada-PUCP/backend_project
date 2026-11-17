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
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';

/** El estado de la cuenta del apoderado solo viaja al Director y al Administrador, que son quienes lo administran. */
function estadoCuentaSoloParaAdministracion(
  apoderado: ApoderadoEntity,
  rolesSesion: string[] | undefined,
): ApoderadoEntity {
  if (!rolesSesion?.some((rol) => rol === Rol.ADMINISTRADOR || rol === Rol.DIRECTOR)) {
    delete apoderado.estadoCuenta;
  }
  return apoderado;
}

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
  async findAll(@CurrentUser('roles') rolesSesion?: string[]): Promise<ApoderadoEntity[]> {
    const apoderados = await this.apoderadosService.findAll();
    return apoderados.map((apoderado) =>
      estadoCuentaSoloParaAdministracion(apoderado, rolesSesion),
    );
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
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('roles') rolesSesion?: string[],
  ): Promise<ApoderadoEntity> {
    return estadoCuentaSoloParaAdministracion(
      await this.apoderadosService.findOne(id),
      rolesSesion,
    );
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
