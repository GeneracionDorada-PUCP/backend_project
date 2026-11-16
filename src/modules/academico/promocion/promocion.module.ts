import { Module } from '@nestjs/common';
import { PromocionController } from './api/promocion.controller.js';
import { PromocionService } from './aplicacion/promocion.service.js';

@Module({ controllers: [PromocionController], providers: [PromocionService], exports: [PromocionService] })
export class PromocionModule {}
