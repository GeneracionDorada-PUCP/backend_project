import { Module } from '@nestjs/common';
import { ComponenteGradoController } from './api/componente-grado.controller.js';
import { ComponenteGradoService } from './aplicacion/componente-grado.service.js';

/**
 * @description Módulo de componente-grado que gestiona la asociación M:N entre componentes curriculares y grados escolares
 */
@Module({
  controllers: [ComponenteGradoController],
  providers: [ComponenteGradoService],
  exports: [ComponenteGradoService],
})
export class ComponenteGradoModule {}
