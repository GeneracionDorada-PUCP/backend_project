import { Module } from '@nestjs/common';
import { EntregableService } from './entregable.service.js';
import { EntregableController } from './entregable.controller.js';

@Module({
  controllers: [EntregableController],
  providers: [EntregableService],
  exports: [EntregableService],
})
export class EntregableModule {}
