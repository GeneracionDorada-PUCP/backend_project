import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../../auditoria/auditoria.module.js';
import { VinculosModule } from '../vinculos/vinculos.module.js';
import { ApoderadosController } from './api/apoderados.controller.js';
import { ApoderadosVinculosController } from './api/apoderados-vinculos.controller.js';
import { ApoderadosService } from './aplicacion/apoderados.service.js';
import { RepositorioApoderados } from './dominio/puertos/repositorio-apoderados.js';
import { RepositorioApoderadosPrisma } from './infraestructura/repositorio-apoderados.prisma.js';

/**
 * @description Submódulo del recurso apoderados: consulta y edición, y los vínculos con sus estudiantes (TR-H09).
 * Importa Auditoría para registrar cada cambio y Vínculos para sus reglas.
 *
 * El orden de los controladores importa: `ApoderadosVinculosController` declara `GET /apoderados/buscar` y debe
 * registrarse antes que `ApoderadosController`, cuyo `GET /apoderados/:id` lo capturaría.
 */
@Module({
  imports: [AuditoriaModule, VinculosModule],
  controllers: [ApoderadosVinculosController, ApoderadosController],
  providers: [
    ApoderadosService,
    { provide: RepositorioApoderados, useClass: RepositorioApoderadosPrisma },
  ],
  exports: [ApoderadosService],
})
export class ApoderadosModule {}
