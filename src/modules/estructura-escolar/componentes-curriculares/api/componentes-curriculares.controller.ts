import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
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
import { ComponentesCurricularesService } from '../aplicacion/componentes-curriculares.service.js';
import { CreateComponenteCurricularDto } from './dto/create-componente-curricular.dto.js';
import { UpdateComponenteCurricularDto } from './dto/update-componente-curricular.dto.js';
import { ComponenteCurricularEntity } from '../dominio/componente-curricular.entity.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';

@ApiTags('componente-curricular')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('componente-curricular')
export class ComponentesCurricularesController {
  constructor(
    private readonly componenteCurricularService: ComponentesCurricularesService,
  ) {}

  @Post()
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registrar un nuevo componente curricular' })
  @ApiResponse({
    status: 201,
    description: 'Componente curricular creado exitosamente',
    type: ComponenteCurricularEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o área curricular inexistente',
  })
  create(
    @Body() createDto: CreateComponenteCurricularDto,
  ): Promise<ComponenteCurricularEntity> {
    return this.componenteCurricularService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar componentes curriculares' })
  @ApiQuery({
    name: 'areaCurricularId',
    required: false,
    description: 'Filtrar por ID del área curricular (UUID)',
  })
  @ApiQuery({
    name: 'buscar',
    required: false,
    description: 'Búsqueda por nombre, código o descripción',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de componentes curriculares',
    type: [ComponenteCurricularEntity],
  })
  findAll(
    @Query('areaCurricularId') areaCurricularId?: string,
    @Query('buscar') buscar?: string,
  ): Promise<ComponenteCurricularEntity[]> {
    return this.componenteCurricularService.findAll({
      areaCurricularId,
      buscar,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de un componente curricular por ID' })
  @ApiParam({ name: 'id', description: 'ID del componente curricular (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Detalle del componente curricular',
    type: ComponenteCurricularEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Componente curricular no encontrado',
  })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ComponenteCurricularEntity> {
    return this.componenteCurricularService.findOne(id);
  }

  @Patch(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar un componente curricular' })
  @ApiParam({ name: 'id', description: 'ID del componente curricular (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Componente curricular actualizado exitosamente',
    type: ComponenteCurricularEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o área curricular inexistente',
  })
  @ApiResponse({
    status: 404,
    description: 'Componente curricular no encontrado',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateDto: UpdateComponenteCurricularDto,
  ): Promise<ComponenteCurricularEntity> {
    return this.componenteCurricularService.update(id, updateDto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Eliminar físicamente un componente curricular' })
  @ApiParam({ name: 'id', description: 'ID del componente curricular (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Componente curricular eliminado exitosamente',
    type: ComponenteCurricularEntity,
  })
  @ApiResponse({
    status: 404,
    description: 'Componente curricular no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'No se puede eliminar porque tiene registros dependientes',
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ComponenteCurricularEntity> {
    return this.componenteCurricularService.remove(id);
  }
}
