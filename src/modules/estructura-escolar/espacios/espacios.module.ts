import { Module } from '@nestjs/common';
import { EspaciosController } from './api/espacios.controller.js';
import { EspaciosService } from './aplicacion/espacios.service.js';
import { RepositorioEspacios } from './dominio/puertos/repositorio-espacios.js';
import { RepositorioEspaciosPrisma } from './infraestructura/repositorio-espacios.prisma.js';

/**
 * @description Submódulo de los espacios (aulas y salas) del colegio: su administración por el Director.
 */
@Module({
  controllers: [EspaciosController],
  providers: [
    EspaciosService,
    { provide: RepositorioEspacios, useClass: RepositorioEspaciosPrisma },
  ],
  exports: [EspaciosService],
})
export class EspaciosModule {}
