import { Controller, Get, Post, Body, Patch, Param, Delete, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { EntregableService } from './entregable.service.js';
import { CreateEntregableDto } from './dto/create-entregable.dto.js';
import { UpdateEntregableDto } from './dto/update-entregable.dto.js';

@ApiTags('entregable')
@Controller('entregable')
export class EntregableController {
  constructor(private readonly entregableService: EntregableService) {}

  @Post()
  create(@Body() createEntregableDto: CreateEntregableDto) {
    return this.entregableService.create(createEntregableDto);
  }

  @Get()
  findAll() {
    return this.entregableService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.entregableService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateEntregableDto: UpdateEntregableDto,
  ) {
    return this.entregableService.update(id, updateEntregableDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.entregableService.remove(id);
  }
}
