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
import { AreaCurricularService } from './area-curricular.service.js';
import { CreateAreaCurricularDto } from './dto/create-area-curricular.dto.js';
import { UpdateAreaCurricularDto } from './dto/update-area-curricular.dto.js';

@Controller('/area-curricular')
@ApiTags('area-curricular')
export class AreaCurricularController {
  constructor(private readonly areaCurricularService: AreaCurricularService) {}

  @Post()
  create(@Body() dto: CreateAreaCurricularDto) {
    return this.areaCurricularService.create(dto);
  }

  @Get()
  findAll() {
    return this.areaCurricularService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.areaCurricularService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAreaCurricularDto) {
    return this.areaCurricularService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.areaCurricularService.remove(id);
  }
}
