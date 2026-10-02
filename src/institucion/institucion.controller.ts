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
import { InstitucionService } from './institucion.service.js';
import { CreateInstitucionDto } from './dto/create-institucion.dto.js';
import { UpdateInstitucionDto } from './dto/update-institucion.dto.js';

@ApiTags('institucion')
@Controller('/institucion')
export class InstitucionController {
    constructor(private readonly institucionService: InstitucionService) { }

    @Post()
    create(@Body() dto: CreateInstitucionDto) {
        return this.institucionService.create(dto);
    }

    @Get()
    findAll() {
        return this.institucionService.findAll();
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.institucionService.findOne(id);
    }

    @Patch(':id')
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateInstitucionDto,
    ) {
        return this.institucionService.update(id, dto);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        return this.institucionService.remove(id);
    }
}
