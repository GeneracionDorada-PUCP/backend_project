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
import { CompetenciaService } from './competencia.service.js';
import { CreateCompetenciaDto } from './dto/create-competencia.dto.js';
import { UpdateCompetenciaDto } from './dto/update-competencia.dto.js';

@Controller('/competencia')
@ApiTags('competencia')
export class CompetenciaController {
    constructor(private readonly competenciaService: CompetenciaService) { }

    @Post()
    create(@Body() dto: CreateCompetenciaDto) {
        return this.competenciaService.create(dto);
    }

    @Get()
    findAll() {
        return this.competenciaService.findAll();
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.competenciaService.findOne(id);
    }

    @Patch(':id')
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateCompetenciaDto,
    ) {
        return this.competenciaService.update(id, dto);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        return this.competenciaService.remove(id);
    }
}
