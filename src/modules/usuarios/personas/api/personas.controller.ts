import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PersonasService } from '../aplicacion/personas.service.js';
import { PersonaEntity } from '../dominio/persona.entity.js';
import { FilterPersonaDto } from './dto/filter-persona.dto.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Controlador HTTP para la recepcion de peticiones y consulta del recurso personas.
 * El directorio expone DNI, correo y teléfono, por eso solo lo consulta el personal del colegio
 * (director, administrador, docente y tutor); estudiantes y apoderados reciben 403.
 */
@ApiTags('personas')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE, Rol.TUTOR)
@Controller('/personas')
export class PersonasController {
  constructor(private readonly personasService: PersonasService) {}

  @Get()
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
  @ApiOperation({
    summary: 'Buscar persona registrada por DNI exacto',
  })
  @ApiResponse({
    status: 200,
    description: 'Persona encontrada o null si no existe',
    type: PersonaEntity,
  })
  async buscarPorDni(@Param('dni') dni: string): Promise<PersonaEntity | null> {
    return await this.personasService.buscarPorDni(dni);
  }
}
