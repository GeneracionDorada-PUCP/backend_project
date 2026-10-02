import { Controller, Post, Get, Patch, Delete, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SeccionGradoAnioService } from './seccion-grado-anio.service.js';
import { CreateSeccionGradoAnioDto } from './dto/create-seccion-grado-anio.dto.js';
import { UpdateSeccionGradoAnioDto } from './dto/update-seccion-grado-anio.dto.js';

@ApiTags('seccion-grado-anio')
@Controller('/seccion-grado-anio')
export class SeccionGradoAnioController {
  constructor(private readonly service: SeccionGradoAnioService) {}

  @Post()
  create(@Body() dto: CreateSeccionGradoAnioDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSeccionGradoAnioDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }
}
