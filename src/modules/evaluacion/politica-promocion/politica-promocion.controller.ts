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
import { PoliticaPromocionService } from './politica-promocion.service.js';
import { CreatePoliticaPromocionDto } from './dto/create-politica-promocion.dto.js';
import { UpdatePoliticaPromocionDto } from './dto/update-politica-promocion.dto.js';

@ApiTags('politica-promocion')
@Controller('/politica-promocion')
export class PoliticaPromocionController {
    constructor(private readonly politicaPromocionService: PoliticaPromocionService) {}

    @Post()
    create(@Body() dto: CreatePoliticaPromocionDto) {
        return this.politicaPromocionService.create(dto);
    }

    @Get()
    findAll() {
        return this.politicaPromocionService.findAll();
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.politicaPromocionService.findOne(id);
    }

    @Patch(':id')
    update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePoliticaPromocionDto) {
        return this.politicaPromocionService.update(id, dto);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        return this.politicaPromocionService.remove(id);
    }
}
