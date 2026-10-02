import { Module } from '@nestjs/common';
import { ComponenteCurricularController } from './componente-curricular.controller.js';
import { ComponenteCurricularService } from './componente-curricular.service.js';

@Module({
  controllers: [ComponenteCurricularController],
  providers: [ComponenteCurricularService],
  exports: [ComponenteCurricularService],
})
export class ComponenteCurricularModule {}
