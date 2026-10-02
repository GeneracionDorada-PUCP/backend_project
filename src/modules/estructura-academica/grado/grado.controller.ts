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
import { GradoService } from './grado.service.js';
import { CreateGradoDto } from './dto/create-grado.dto.js';
import { UpdateGradoDto } from './dto/update-grado.dto.js';

@ApiTags('grado')
@Controller('/grado')
export class GradoController {
    constructor(private readonly gradoService: GradoService) { }

    @Post()
    create(@Body() dto: CreateGradoDto) {
        return this.gradoService.create(dto);
    }

    @Get()
    findAll() {
        return this.gradoService.findAll();
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.gradoService.findOne(id);
    }

    @Patch(':id')
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateGradoDto,
    ) {
        return this.gradoService.update(id, dto);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        return this.gradoService.remove(id);
    }
}
