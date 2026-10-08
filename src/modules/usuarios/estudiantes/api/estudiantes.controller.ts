import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { EstudiantesService } from '../aplicacion/estudiantes.service.js';
import { CreateEstudianteDto } from './dto/create-estudiante.dto.js';
import { UpdateEstudianteDto } from './dto/update-estudiante.dto.js';
import { EstudianteEntity } from '../dominio/estudiante.entity.js';

/**
 * @description Controlador HTTP para la gestión del recurso estudiantes
 */
@Controller('/estudiantes')
@ApiTags('estudiantes')
export class EstudiantesController {
  constructor(private readonly estudiantesService: EstudiantesService) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar un nuevo estudiante de forma integral',
    description: 'Crea el registro de persona, estudiante y opcionalmente asocia el apoderado en una transacción atómica.',
  })
  @ApiResponse({
    status: 201,
    description: 'Estudiante creado exitosamente',
    type: EstudianteEntity,
  })
  create(@Body() createEstudianteDto: CreateEstudianteDto): Promise<EstudianteEntity> {
    return this.estudiantesService.create(createEstudianteDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar todos los estudiantes activos',
    description: 'Retorna el listado de estudiantes que no han sido eliminados lógicamente.',
  })
  @ApiResponse({
    status: 200,
    description: 'Listado de estudiantes obtenido exitosamente',
    type: [EstudianteEntity],
  })
  findAll(): Promise<EstudianteEntity[]> {
    return this.estudiantesService.findAll();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Obtener el detalle de un estudiante por su ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Estudiante encontrado exitosamente',
    type: EstudianteEntity,
  })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<EstudianteEntity> {
    return this.estudiantesService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar la información de un estudiante',
  })
  @ApiResponse({
    status: 200,
    description: 'Estudiante actualizado exitosamente',
    type: EstudianteEntity,
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateEstudianteDto: UpdateEstudianteDto,
  ): Promise<EstudianteEntity> {
    return this.estudiantesService.update(id, updateEstudianteDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Eliminar lógicamente un estudiante',
  })
  @ApiResponse({
    status: 200,
    description: 'Estudiante eliminado lógicamente',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ message: string }> {
    return this.estudiantesService.remove(id);
  }
}
