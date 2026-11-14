import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PersonasService } from '../aplicacion/personas.service.js';
import { PerfilUsuarioEntity } from '../dominio/perfil-usuario.entity.js';
import { PersonaEntity } from '../dominio/persona.entity.js';
import { FilterPersonaDto } from './dto/filter-persona.dto.js';
import { UpdatePerfilDto } from './dto/update-perfil.dto.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Controlador HTTP para la recepcion de peticiones y consulta del recurso personas.
 * El directorio general expone DNI, correo y teléfono, por eso solo lo consulta el personal del colegio
 * (director, administrador, docente y tutor); estudiantes y apoderados reciben 403 en el directorio.
 * Los endpoints de perfil propio (/personas/mi-perfil) permiten a cualquier usuario autenticado
 * consultar (TR-H14) y actualizar sus datos de contacto (TR-H17).
 */
@ApiTags('personas')
@ApiBearerAuth()
@Controller('/personas')
export class PersonasController {
  constructor(private readonly personasService: PersonasService) {}

  @Get('/mi-perfil')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Consultar los datos del perfil del usuario con sesión iniciada (TR-H14)',
  })
  @ApiResponse({
    status: 200,
    description: 'Datos del perfil propio obtenidos correctamente',
    type: PerfilUsuarioEntity,
  })
  @ApiResponse({
    status: 401,
    description: 'No autenticado o token inválido',
  })
  @ApiResponse({
    status: 404,
    description: 'Perfil de usuario no encontrado',
  })
  async obtenerMiPerfil(
    @CurrentUser('id') cuentaUsuarioId: string,
  ): Promise<PerfilUsuarioEntity> {
    return await this.personasService.obtenerMiPerfil(cuentaUsuarioId);
  }

  @Patch('/mi-perfil')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Modificar los datos de contacto del perfil propio (TR-H17)',
  })
  @ApiResponse({
    status: 200,
    description: 'Datos de contacto actualizados correctamente',
    type: PerfilUsuarioEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos de entrada inválidos o intento de modificar campos no permitidos',
  })
  @ApiResponse({
    status: 401,
    description: 'No autenticado o token inválido',
  })
  @ApiResponse({
    status: 404,
    description: 'Perfil de usuario no encontrado',
  })
  async actualizarMiPerfil(
    @CurrentUser('id') cuentaUsuarioId: string,
    @Body() dto: UpdatePerfilDto,
  ): Promise<PerfilUsuarioEntity> {
    return await this.personasService.actualizarMiPerfil(cuentaUsuarioId, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE, Rol.TUTOR)
  @ApiOperation({
    summary: 'Listar personas registradas con opciones de busqueda y filtrado',
  })
  @ApiResponse({
    status: 200,
    description: 'Listado de personas obtenido correctamente',
    type: [PersonaEntity],
  })
  @ApiResponse({
    status: 401,
    description: 'No autenticado o token inválido',
  })
  @ApiResponse({
    status: 403,
    description: 'El rol del usuario no permite consultar el directorio',
  })
  async listarPersonas(@Query() filtro: FilterPersonaDto): Promise<PersonaEntity[]> {
    return await this.personasService.listarPersonas(filtro);
  }

  @Get('/dni/:dni')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE, Rol.TUTOR)
  @ApiOperation({
    summary: 'Buscar persona registrada por DNI exacto',
  })
  @ApiResponse({
    status: 200,
    description: 'Persona encontrada o null si no existe',
    type: PersonaEntity,
  })
  @ApiResponse({
    status: 401,
    description: 'No autenticado o token inválido',
  })
  @ApiResponse({
    status: 403,
    description: 'El rol del usuario no permite consultar el directorio',
  })
  async buscarPorDni(@Param('dni') dni: string): Promise<PersonaEntity | null> {
    return await this.personasService.buscarPorDni(dni);
  }
}
