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
import { ApiTags } from '@nestjs/swagger';
import { ComponenteCurricularService } from './componente-curricular.service.js';
import { CreateComponenteCurricularDto } from './dto/create-componente-curricular.dto.js';
import { UpdateComponenteCurricularDto } from './dto/update-componente-curricular.dto.js';

@Controller('/componente-curricular')
@ApiTags('componente-curricular')
export class ComponenteCurricularController {
  constructor(private readonly componenteCurricularService: ComponenteCurricularService) {}

  @Post()
  create(@Body() createDto: CreateComponenteCurricularDto) {
    return this.componenteCurricularService.create(createDto);
  }

  @Get()
  findAll() {
    return this.componenteCurricularService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.componenteCurricularService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateDto: UpdateComponenteCurricularDto,
  ) {
    return this.componenteCurricularService.update(id, updateDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.componenteCurricularService.remove(id);
  }
}
