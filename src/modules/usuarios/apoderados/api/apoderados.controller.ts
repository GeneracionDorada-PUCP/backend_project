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
import { ApoderadosService } from '../aplicacion/apoderados.service.js';
import { CreateApoderadoDto } from './dto/create-apoderado.dto.js';
import { UpdateApoderadoDto } from './dto/update-apoderado.dto.js';
import { ApoderadoEntity } from '../dominio/apoderado.entity.js';

/**
 * @description Controlador HTTP para la gestión del recurso apoderados
 */
@Controller('/apoderados')
@ApiTags('apoderados')
export class ApoderadosController {
  constructor(private readonly apoderadosService: ApoderadosService) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar un nuevo apoderado',
    description: 'Crea el registro de persona, apoderado y opcionalmente vincula a un estudiante.',
  })
  @ApiResponse({
    status: 201,
    description: 'Apoderado creado exitosamente',
    type: ApoderadoEntity,
  })
  create(@Body() createApoderadoDto: CreateApoderadoDto): Promise<ApoderadoEntity> {
    return this.apoderadosService.create(createApoderadoDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar todos los apoderados activos',
    description: 'Retorna el listado de apoderados que no han sido eliminados lógicamente.',
  })
  @ApiResponse({
    status: 200,
    description: 'Listado de apoderados obtenido exitosamente',
    type: [ApoderadoEntity],
  })
  findAll(): Promise<ApoderadoEntity[]> {
    return this.apoderadosService.findAll();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Obtener el detalle de un apoderado por su ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Apoderado encontrado exitosamente',
    type: ApoderadoEntity,
  })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ApoderadoEntity> {
    return this.apoderadosService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar los datos de un apoderado',
  })
  @ApiResponse({
    status: 200,
    description: 'Apoderado actualizado exitosamente',
    type: ApoderadoEntity,
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateApoderadoDto: UpdateApoderadoDto,
  ): Promise<ApoderadoEntity> {
    return this.apoderadosService.update(id, updateApoderadoDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Eliminar lógicamente un apoderado',
  })
  @ApiResponse({
    status: 200,
    description: 'Apoderado eliminado lógicamente',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ message: string }> {
    return this.apoderadosService.remove(id);
  }
}
