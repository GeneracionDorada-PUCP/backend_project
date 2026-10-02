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
import { AnioEscolarService } from './anio-escolar.service.js';
import { CreateAnioEscolarDto } from './dto/create-anio-escolar.dto.js';
import { UpdateAnioEscolarDto } from './dto/update-anio-escolar.dto.js';

@Controller('/anio-escolar')
@ApiTags('anio-escolar')
export class AnioEscolarController {
  constructor(private readonly anioEscolarService: AnioEscolarService) {}

  @Post()
  create(@Body() dto: CreateAnioEscolarDto) {
    return this.anioEscolarService.create(dto);
  }

  @Get()
  findAll() {
    return this.anioEscolarService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.anioEscolarService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAnioEscolarDto) {
    return this.anioEscolarService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.anioEscolarService.remove(id);
  }
}
