import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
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
import { PoliticaPromocionService } from '../aplicacion/politica-promocion.service.js';
import { CreatePoliticaPromocionDto } from './dto/create-politica-promocion.dto.js';
import { UpdatePoliticaPromocionDto } from './dto/update-politica-promocion.dto.js';
import { PoliticaPromocionEntity } from '../dominio/politica-promocion.entity.js';
import { estado_politica } from '../dominio/politica-promocion.types.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('politica-promocion')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('politica-promocion')
export class PoliticaPromocionController {
  constructor(
    private readonly politicaPromocionService: PoliticaPromocionService,
  ) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar una nueva política de promoción' })
  @ApiResponse({
    status: 201,
    description: 'Política de promoción registrada exitosamente',
    type: PoliticaPromocionEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o fecha_fin menor que fecha_inicio',
  })
  create(
    @Body() dto: CreatePoliticaPromocionDto,
  ): Promise<PoliticaPromocionEntity> {
    return this.politicaPromocionService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar políticas de promoción con filtros' })
  @ApiQuery({
    name: 'estado',
    enum: estado_politica,
    required: false,
    description: 'Filtrar por estado (VIGENTE / INACTIVA)',
  })
  @ApiQuery({
    name: 'buscar',
    required: false,
    description: 'Búsqueda por nombre o versión',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de políticas de promoción',
    type: [PoliticaPromocionEntity],
  })
  findAll(
    @Query('estado') estado?: estado_politica,
    @Query('buscar') buscar?: string,
  ): Promise<PoliticaPromocionEntity[]> {
    return this.politicaPromocionService.findAll({ estado, buscar });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de una política por ID' })
  @ApiParam({ name: 'id', description: 'ID de la política (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle de la política de promoción',
    type: PoliticaPromocionEntity,
  })
  @ApiResponse({ status: 404, description: 'Política no encontrada' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PoliticaPromocionEntity> {
    return this.politicaPromocionService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar una política de promoción' })
  @ApiParam({ name: 'id', description: 'ID de la política (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Política actualizada exitosamente',
    type: PoliticaPromocionEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o fecha_fin menor que fecha_inicio',
  })
  @ApiResponse({ status: 404, description: 'Política no encontrada' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePoliticaPromocionDto,
  ): Promise<PoliticaPromocionEntity> {
    return this.politicaPromocionService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Inactivar una política de promoción (borrado lógico)',
  })
  @ApiParam({ name: 'id', description: 'ID de la política (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Política inactivada exitosamente',
    type: PoliticaPromocionEntity,
  })
  @ApiResponse({ status: 404, description: 'Política no encontrada' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PoliticaPromocionEntity> {
    return this.politicaPromocionService.remove(id);
  }
}
