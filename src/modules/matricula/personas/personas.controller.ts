import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FilterPersonaDto } from './dto/filter-persona.dto.js';
import { PersonaEntity } from './entities/persona.entity.js';
import { PersonasService } from './personas.service.js';

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Controlador HTTP para la recepcion de peticiones y consulta del recurso personas
 */
@Controller('/personas')
@ApiTags('personas')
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
  async listarPersonas(
    @Query() filtro: FilterPersonaDto,
  ): Promise<PersonaEntity[]> {
    return await this.personasService.listarPersonas(filtro);
  }
}
