import { Module } from '@nestjs/common';
import { GradoController } from './grado.controller.js';
import { GradoService } from './grado.service.js';
import { LoggerService } from '../../../common/logger/logger.service.js';

@Module({
  controllers: [GradoController],
  providers: [GradoService, LoggerService],
  exports: [GradoService],
})
export class GradoModule {}
