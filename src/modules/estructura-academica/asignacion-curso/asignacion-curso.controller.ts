import {
    Controller,
    Post,
    Get,
    Patch,
    Delete,
    Body,
    Param,
    ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AsignacionCursoService } from './asignacion-curso.service.js';
import { CreateAsignacionCursoDto } from './dto/create-asignacion-curso.dto.js';
import { UpdateAsignacionCursoDto } from './dto/update-asignacion-curso.dto.js';

@Controller('/asignacion-curso')
@ApiTags('asignacion-curso')
export class AsignacionCursoController {
  constructor(private readonly asignacionCursoService: AsignacionCursoService) {}

  @Post()
  create(@Body() dto: CreateAsignacionCursoDto) {
    return this.asignacionCursoService.create(dto);
  }

  @Get()
  findAll() {
    return this.asignacionCursoService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.asignacionCursoService.findOne(id);
  }

  @Get('docente/:docenteId')
  findByDocente(@Param('docenteId', ParseUUIDPipe) docenteId: string) {
    return this.asignacionCursoService.findByDocente(docenteId);
  }

  @Get('componente/:componenteId')
  findByComponente(@Param('componenteId', ParseUUIDPipe) componenteId: string) {
    return this.asignacionCursoService.findByComponente(componenteId);
  }

  @Get('horario/:horarioId')
  findByHorario(@Param('horarioId', ParseUUIDPipe) horarioId: string) {
    return this.asignacionCursoService.findByHorario(horarioId);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAsignacionCursoDto,
  ) {
    return this.asignacionCursoService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.asignacionCursoService.remove(id);
  }
}
