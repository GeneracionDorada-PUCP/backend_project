import { Module } from '@nestjs/common';
import { ConsultaJornada } from '../armado-horarios/dominio/puertos/consulta-jornada.js';
import { ConsultaJornadaPrisma } from '../armado-horarios/infraestructura/consulta-jornada.prisma.js';
import { MiHorarioController } from './api/mi-horario.controller.js';
import { MiHorarioService } from './aplicacion/mi-horario.service.js';
import { ConsultaMiHorario } from './dominio/puertos/consulta-mi-horario.js';
import { ConsultaMiHorarioPrisma } from './infraestructura/consulta-mi-horario.prisma.js';

/**
 * @description Submódulo «Mi horario» del docente (OP-H13): solo lectura de sus clases en horarios
 * aprobados. Reusa del armado la lectura de la jornada del año.
 */
@Module({
  controllers: [MiHorarioController],
  providers: [
    MiHorarioService,
    { provide: ConsultaMiHorario, useClass: ConsultaMiHorarioPrisma },
    { provide: ConsultaJornada, useClass: ConsultaJornadaPrisma },
  ],
})
export class MiHorarioModule {}
