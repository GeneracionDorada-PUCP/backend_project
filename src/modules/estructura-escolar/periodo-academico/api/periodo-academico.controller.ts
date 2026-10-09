import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Delete,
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
import { PeriodoAcademicoService } from '../aplicacion/periodo-academico.service.js';
import { CreatePeriodoAcademicoDto } from './dto/create-periodo-academico.dto.js';
import { UpdatePeriodoAcademicoDto } from './dto/update-periodo-academico.dto.js';
import { PeriodoAcademicoEntity } from '../dominio/periodo-academico.entity.js';
import { estado_periodo } from '../dominio/periodo-academico.types.js';
import { JwtAuthGuard } from '../../../autenticacion/infraestructura/jwt-auth.guard.js';
import { RolesGuard } from '../../../autenticacion/infraestructura/roles.guard.js';
import { Roles } from '../../../autenticacion/api/decorators/roles.decorator.js';
import { Rol } from '../../../autenticacion/dominio/roles.constants.js';

@ApiTags('periodo-academico')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('periodo-academico')
export class PeriodoAcademicoController {
  constructor(
    private readonly periodoAcademicoService: PeriodoAcademicoService,
  ) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar un nuevo periodo académico' })
  @ApiResponse({
    status: 201,
    description: 'Periodo académico registrado exitosamente',
    type: PeriodoAcademicoEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o fechas inconsistentes',
  })
  @ApiResponse({
    status: 409,
    description: 'Conflicto por orden duplicado o más de un periodo abierto',
  })
  create(
    @Body() createDto: CreatePeriodoAcademicoDto,
  ): Promise<PeriodoAcademicoEntity> {
    return this.periodoAcademicoService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar periodos académicos' })
  @ApiQuery({
    name: 'anioEscolarId',
    required: false,
    description: 'Filtrar por ID del año escolar (UUID)',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    enum: estado_periodo,
    description: 'Filtrar por estado del periodo (ABIERTO / CERRADO)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de periodos académicos',
    type: [PeriodoAcademicoEntity],
  })
  findAll(
    @Query('anioEscolarId') anioEscolarId?: string,
    @Query('estado') estado?: estado_periodo,
  ): Promise<PeriodoAcademicoEntity[]> {
    return this.periodoAcademicoService.findAll({
      anioEscolarId,
      estado,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de un periodo académico por ID' })
  @ApiParam({ name: 'id', description: 'ID del periodo académico (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle del periodo académico',
    type: PeriodoAcademicoEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Periodo académico no encontrado',
  })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PeriodoAcademicoEntity> {
    return this.periodoAcademicoService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar un periodo académico' })
  @ApiParam({ name: 'id', description: 'ID del periodo académico (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Periodo académico actualizado exitosamente',
    type: PeriodoAcademicoEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o fechas inconsistentes',
  })
  @ApiResponse({
    status: 404,
    description: 'Periodo académico no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'Conflicto por orden duplicado o más de un periodo abierto',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateDto: UpdatePeriodoAcademicoDto,
  ): Promise<PeriodoAcademicoEntity> {
    return this.periodoAcademicoService.update(id, updateDto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar físicamente un periodo académico' })
  @ApiParam({ name: 'id', description: 'ID del periodo académico (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Periodo académico eliminado exitosamente',
    type: PeriodoAcademicoEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Periodo académico no encontrado',
  })
  @ApiResponse({
    status: 409,
    description:
      'No se puede eliminar porque tiene entregables o notas asociadas',
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PeriodoAcademicoEntity> {
    return this.periodoAcademicoService.remove(id);
  }
}
