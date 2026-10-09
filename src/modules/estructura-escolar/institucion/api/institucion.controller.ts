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
import { InstitucionService } from '../aplicacion/institucion.service.js';
import { CreateInstitucionDto } from './dto/create-institucion.dto.js';
import { UpdateInstitucionDto } from './dto/update-institucion.dto.js';
import { InstitucionEntity } from '../dominio/institucion.entity.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('institucion')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('institucion')
export class InstitucionController {
  constructor(private readonly institucionService: InstitucionService) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar una nueva institución educativa' })
  @ApiResponse({
    status: 201,
    description: 'Institución registrada exitosamente',
    type: InstitucionEntity,
  })
  @ApiResponse({ status: 409, description: 'Conflicto por código modular duplicado' })
  create(@Body() dto: CreateInstitucionDto): Promise<InstitucionEntity> {
    return this.institucionService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar instituciones educativas' })
  @ApiQuery({
    name: 'buscar',
    required: false,
    description: 'Búsqueda por nombre o código modular',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de instituciones',
    type: [InstitucionEntity],
  })
  findAll(@Query('buscar') buscar?: string): Promise<InstitucionEntity[]> {
    return this.institucionService.findAll({ buscar });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de una institución por ID' })
  @ApiParam({ name: 'id', description: 'ID de la institución (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle de la institución',
    type: InstitucionEntity,
  })
  @ApiResponse({ status: 404, description: 'Institución no encontrada' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<InstitucionEntity> {
    return this.institucionService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar una institución educativa' })
  @ApiParam({ name: 'id', description: 'ID de la institución (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Institución actualizada exitosamente',
    type: InstitucionEntity,
  })
  @ApiResponse({ status: 404, description: 'Institución no encontrada' })
  @ApiResponse({ status: 409, description: 'Conflicto por código modular duplicado' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInstitucionDto,
  ): Promise<InstitucionEntity> {
    return this.institucionService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar una institución educativa' })
  @ApiParam({ name: 'id', description: 'ID de la institución (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Institución eliminada exitosamente',
    type: InstitucionEntity,
  })
  @ApiResponse({ status: 404, description: 'Institución no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'No se puede eliminar porque tiene años escolares asociados',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<InstitucionEntity> {
    return this.institucionService.remove(id);
  }
}
