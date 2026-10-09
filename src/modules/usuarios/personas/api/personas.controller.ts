import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PersonasService } from '../aplicacion/personas.service.js';
import { PersonaEntity } from '../dominio/persona.entity.js';
import { FilterPersonaDto } from './dto/filter-persona.dto.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Controlador HTTP para la recepcion de peticiones y consulta del recurso personas.
 * Protegido con JwtAuthGuard: cualquier usuario con sesión activa puede consultar el directorio de personas.
 */
@ApiTags('personas')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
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
  async listarPersonas(
    @Query() filtro: FilterPersonaDto,
  ): Promise<PersonaEntity[]> {
    return await this.personasService.listarPersonas(filtro);
  }
}
