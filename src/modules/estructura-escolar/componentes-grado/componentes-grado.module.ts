import { Module } from '@nestjs/common';
import { ComponentesGradoController } from './api/componentes-grado.controller.js';
import { ComponentesGradoService } from './aplicacion/componentes-grado.service.js';

/**
 * @description Módulo de componente-grado que gestiona la asociación M:N entre componentes curriculares y grados escolares
 */
@Module({
  controllers: [ComponentesGradoController],
  providers: [ComponentesGradoService],
  exports: [ComponentesGradoService],
})
export class ComponentesGradoModule {}
