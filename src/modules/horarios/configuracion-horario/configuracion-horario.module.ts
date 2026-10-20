import { Module } from '@nestjs/common';
import { ConfiguracionHorarioController } from './api/configuracion-horario.controller.js';
import { ConfiguracionHorarioService } from './aplicacion/configuracion-horario.service.js';
import { RepositorioConfiguracionHorario } from './dominio/repositorio-configuracion-horario.js';
import { RepositorioConfiguracionHorarioPrisma } from './infraestructura/repositorio-configuracion-horario.prisma.js';

@Module({
  controllers: [ConfiguracionHorarioController],
  providers: [
    ConfiguracionHorarioService,
    { provide: RepositorioConfiguracionHorario, useClass: RepositorioConfiguracionHorarioPrisma },
  ],
})
export class ConfiguracionHorarioModule {}
