import { Controller, Get, Post, Body, Param, Patch, Delete, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PeriodoAcademicoService } from './periodo-academico.service.js';
import { CreatePeriodoAcademicoDto } from './dto/create-periodo-academico.dto.js';
import { UpdatePeriodoAcademicoDto } from './dto/update-periodo-academico.dto.js';

@Controller('periodo-academico')
export class PeriodoAcademicoController {
  constructor(private readonly periodoAcademicoService: PeriodoAcademicoService) { }

  @Post()
  async create(@Body() createDto: CreatePeriodoAcademicoDto) {
    return this.periodoAcademicoService.create(createDto);
  }

  @Get()
  async findAll() {
    return this.periodoAcademicoService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.periodoAcademicoService.findOne(id);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateDto: UpdatePeriodoAcademicoDto) {
    return this.periodoAcademicoService.update(id, updateDto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.periodoAcademicoService.remove(id);
  }
}
