import { Module } from '@nestjs/common';
import { ApoderadosController } from './apoderados.controller.js';
import { ApoderadosService } from './apoderados.service.js';

@Module({
  controllers: [ApoderadosController],
  providers: [ApoderadosService],
  exports: [ApoderadosService],
})
export class ApoderadosModule {}
