
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../../prisma/prisma.module.js';
import { ConfiguracionFinancieraController } from './api/configuracion-financiera.controller.js';
import { ConfiguracionFinancieraService } from './aplicacion/configuracion-financiera.service.js';

/**
 * @description Submódulo de configuración financiera
 * de los años escolares.
 */
@Module({
  imports: [PrismaModule],
  controllers: [ConfiguracionFinancieraController],
  providers: [ConfiguracionFinancieraService],
  exports: [ConfiguracionFinancieraService],
})
export class ConfiguracionFinancieraModule {}
