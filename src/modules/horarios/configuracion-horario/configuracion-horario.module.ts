import { Module } from '@nestjs/common';
import { ConfiguracionHorarioController } from './api/configuracion-horario.controller.js';
import { ConfiguracionHorarioService } from './aplicacion/configuracion-horario.service.js';
import { RepositorioConfiguracionHorario } from './dominio/puertos/repositorio-configuracion-horario.js';
import { RepositorioConfiguracionHorarioPrisma } from './infraestructura/repositorio-configuracion-horario.prisma.js';

/**
 * @description Submódulo de la jornada escolar de un año: parámetros, recesos y franjas horarias
 * sobre las que se arman los horarios de las secciones.
 */
@Module({
  controllers: [ConfiguracionHorarioController],
  providers: [
    ConfiguracionHorarioService,
    { provide: RepositorioConfiguracionHorario, useClass: RepositorioConfiguracionHorarioPrisma },
  ],
})
export class ConfiguracionHorarioModule {}
