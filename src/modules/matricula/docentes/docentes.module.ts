import { Module } from '@nestjs/common';
import { DocentesController } from './docentes.controller.js';
import { DocentesService } from './docentes.service.js';
import { LoggerService } from '../../../common/logger/logger.service.js';

@Module({
  controllers: [DocentesController],
  providers: [DocentesService, LoggerService],
  exports: [DocentesService],
})
export class DocentesModule {}

