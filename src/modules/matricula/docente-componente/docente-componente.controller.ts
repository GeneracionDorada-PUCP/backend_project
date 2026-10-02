import {
    Controller,
    Post,
    Get,
    Delete,
    Body,
    Param,
    ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DocenteComponenteService } from './docente-componente.service.js';
import { CreateDocenteComponenteDto } from './dto/create-docente-componente.dto.js';

@Controller('/docente-componente')
@ApiTags('docente-componente')
export class DocenteComponenteController {
    constructor(
        private readonly docenteComponenteService: DocenteComponenteService,
    ) { }

    @Post()
    create(@Body() dto: CreateDocenteComponenteDto) {
        return this.docenteComponenteService.create(dto);
    }

    @Get()
    findAll() {
        return this.docenteComponenteService.findAll();
    }

    @Get('docente/:docenteId')
    findByDocente(@Param('docenteId', ParseUUIDPipe) docenteId: string) {
        return this.docenteComponenteService.findByDocente(docenteId);
    }

    @Delete(':docenteId/:componenteCurricularId')
    remove(
        @Param('docenteId', ParseUUIDPipe) docenteId: string,
        @Param('componenteCurricularId', ParseUUIDPipe) componenteCurricularId: string,
    ) {
        return this.docenteComponenteService.remove(docenteId, componenteCurricularId);
    }
}
