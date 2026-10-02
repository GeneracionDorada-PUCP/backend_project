import {
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  Controller,
} from '@nestjs/common';
import { ApoderadosService } from './apoderados.service.js';
import { CreateApoderadoDto } from './dto/create-apoderado.dto.js';
import { UpdateApoderadoDto } from './dto/update-apoderado.dto.js';
import { ApiTags } from '@nestjs/swagger';

@Controller('/apoderados')
@ApiTags('apoderados')
export class ApoderadosController {
  constructor(private readonly apoderadosService: ApoderadosService) {}

  @Post()
  create(@Body() createApoderadoDto: CreateApoderadoDto) {
    return this.apoderadosService.create(createApoderadoDto);
  }

  @Get()
  findAll() {
    return this.apoderadosService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.apoderadosService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateApoderadoDto: UpdateApoderadoDto,
  ) {
    return this.apoderadosService.update(id, updateApoderadoDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.apoderadosService.remove(id);
  }
}
