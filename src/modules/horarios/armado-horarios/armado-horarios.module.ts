import { Module } from '@nestjs/common';
import { ArmadoHorariosController } from './api/armado-horarios.controller.js';
import { AdvertenciasHorarioService } from './aplicacion/advertencias-horario.service.js';
import { AprobacionHorarioService } from './aplicacion/aprobacion-horario.service.js';
import { ArmadoHorarioService } from './aplicacion/armado-horario.service.js';
import { ConsultaHorarioService } from './aplicacion/consulta-horario.service.js';
import { ContextoHorarioService } from './aplicacion/contexto-horario.service.js';
import { ConsultaDocentes } from './dominio/puertos/consulta-docentes.js';
import { ConsultaEspacios } from './dominio/puertos/consulta-espacios.js';
import { ConsultaEstructura } from './dominio/puertos/consulta-estructura.js';
import { ConsultaJornada } from './dominio/puertos/consulta-jornada.js';
import { ConsultaOcupacionDocente } from './dominio/puertos/consulta-ocupacion-docente.js';
import { ConsultaOcupacionEspacio } from './dominio/puertos/consulta-ocupacion-espacio.js';
import { RepositorioHorario } from './dominio/puertos/repositorio-horario.js';
import { ConsultaDocentesPrisma } from './infraestructura/consulta-docentes.prisma.js';
import { ConsultaEspaciosPrisma } from './infraestructura/consulta-espacios.prisma.js';
import { ConsultaEstructuraPrisma } from './infraestructura/consulta-estructura.prisma.js';
import { ConsultaJornadaPrisma } from './infraestructura/consulta-jornada.prisma.js';
import { ConsultaOcupacionDocentePrisma } from './infraestructura/consulta-ocupacion-docente.prisma.js';
import { ConsultaOcupacionEspacioPrisma } from './infraestructura/consulta-ocupacion-espacio.prisma.js';
import { RepositorioHorarioPrisma } from './infraestructura/repositorio-horario.prisma.js';

/**
 * @description Submódulo de armado de horarios por sección (OP-H12): conecta los puertos del
 * dominio con sus adaptadores de Prisma y expone los casos de uso por HTTP.
 */
@Module({
  controllers: [ArmadoHorariosController],
  providers: [
    ContextoHorarioService,
    AdvertenciasHorarioService,
    ConsultaHorarioService,
    ArmadoHorarioService,
    AprobacionHorarioService,
    { provide: RepositorioHorario, useClass: RepositorioHorarioPrisma },
    { provide: ConsultaJornada, useClass: ConsultaJornadaPrisma },
    { provide: ConsultaOcupacionDocente, useClass: ConsultaOcupacionDocentePrisma },
    { provide: ConsultaEstructura, useClass: ConsultaEstructuraPrisma },
    { provide: ConsultaDocentes, useClass: ConsultaDocentesPrisma },
    { provide: ConsultaEspacios, useClass: ConsultaEspaciosPrisma },
    { provide: ConsultaOcupacionEspacio, useClass: ConsultaOcupacionEspacioPrisma },
  ],
})
export class ArmadoHorariosModule {}
