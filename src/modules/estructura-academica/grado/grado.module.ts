import { Module } from '@nestjs/common';
import { GradoController } from './grado.controller.js';
import { GradoService } from './grado.service.js';

@Module({
    controllers: [GradoController],
    providers: [GradoService],
    exports: [GradoService],
})
export class GradoModule { }
