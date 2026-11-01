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
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';

/**
 * @description Endpoints de componentes curriculares (AC-H22). El Director registra los cursos
 * propios de la institución; el catálogo de áreas y competencias del MINEDU no se modifica aquí.
 */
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
  @Auditar('CREAR_COMPONENTE_CURRICULAR', 'componente_curricular')
  @ApiOperation({ summary: 'Registrar un nuevo componente curricular' })
  @ApiResponse({
    status: 201,
    description: 'Componente curricular creado exitosamente',
    type: ComponenteCurricularEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos, área curricular u horas semanales',
  })
  @ApiResponse({
    status: 409,
    description: 'El código interno ya está registrado',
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
    name: 'gradoId',
    required: false,
    description: 'Filtrar por ID del grado en el que se aplica (UUID)',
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
    @Query('gradoId') gradoId?: string,
    @Query('buscar') buscar?: string,
  ): Promise<ComponenteCurricularEntity[]> {
    return this.componenteCurricularService.findAll({
      areaCurricularId,
      gradoId,
      buscar,
    });
  }

  @Get('catalogo')
  @ApiOperation({ summary: 'Listar cursos vigentes para un año y códigos reservados' })
  @ApiQuery({ name: 'anioEscolarId', required: true, description: 'Año escolar (UUID)' })
  catalogo(@Query('anioEscolarId', ParseUUIDPipe) anioEscolarId: string) {
    return this.componenteCurricularService.catalogo(anioEscolarId);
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
  @Auditar('ACTUALIZAR_COMPONENTE_CURRICULAR', 'componente_curricular')
  @ApiOperation({ summary: 'Actualizar un componente curricular' })
  @ApiParam({ name: 'id', description: 'ID del componente curricular (UUID)' })
  @ApiResponse({
    status: 200,
    description: 'Componente curricular actualizado exitosamente',
    type: ComponenteCurricularEntity,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos, área curricular u horas semanales',
  })
  @ApiResponse({
    status: 404,
    description: 'Componente curricular no encontrado',
  })
  @ApiResponse({
    status: 409,
    description: 'El código interno ya está registrado en otro componente',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateDto: UpdateComponenteCurricularDto,
  ): Promise<ComponenteCurricularEntity> {
    return this.componenteCurricularService.update(id, updateDto);
  }

  @Delete(':id')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @Auditar('ELIMINAR_COMPONENTE_CURRICULAR', 'componente_curricular')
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
    @Query('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
  ): Promise<ComponenteCurricularEntity> {
    return this.componenteCurricularService.remove(id, anioEscolarId);
  }
}
