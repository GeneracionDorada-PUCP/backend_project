import { Module } from '@nestjs/common';
import { ConsolidacionAnualService } from './aplicacion/consolidacion-anual.service.js';

@Module({ providers: [ConsolidacionAnualService], exports: [ConsolidacionAnualService] })
export class ConsolidacionAnualModule {}
