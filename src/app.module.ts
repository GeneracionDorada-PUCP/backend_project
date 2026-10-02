import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { PrismaModule } from './database/prisma.module.js';
import { EstudiantesController } from './estudiantes/estudiantes.controller.js';
import { EstudiantesService } from './estudiantes/estudiantes.service.js';
import { EstudiantesModule } from './estudiantes/estudiantes.module.js';
import { ApoderadosModule } from './apoderados/apoderados.module.js';
import { ApoderadosController } from './apoderados/apoderados.controller.js';
import { ApoderadosService } from './apoderados/apoderados.service.js';
import { DocentesModule } from './docentes/docentes.module.js';
import { DocentesController } from './docentes/docentes.controller.js';
import { DocentesService } from './docentes/docentes.service.js';
import { ComponenteCurricularModule } from './componente-curricular/componente-curricular.module.js';
import { AreaCurricularModule } from './area-curricular/area-curricular.module.js';
import { CompetenciaModule } from './competencia/competencia.module.js';
import { DocenteComponenteModule } from './docente-componente/docente-componente.module.js';
import { AsignacionCursoModule } from './asignacion-curso/asignacion-curso.module.js';
import { PrismaService } from './database/prisma.service.js';
import { AnioEscolarModule } from './anio-escolar/anio-escolar.module.js';
import { InstitucionModule } from './institucion/institucion.module.js';
import { PoliticaPromocionModule } from './politica-promocion/politica-promocion.module.js';
import { GradoModule } from './grado/grado.module.js';
import { HorarioModule } from './horario/horario.module.js';
import { PeriodoAcademicoModule } from './periodo-academico/periodo-academico.module.js';
import { SeccionGradoAnioModule } from './seccion-grado-anio/seccion-grado-anio.module.js';
import { EntregableModule } from './entregable/entregable.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [PrismaModule, EstudiantesModule, ApoderadosModule, DocentesModule, ComponenteCurricularModule, AreaCurricularModule, CompetenciaModule, DocenteComponenteModule, AsignacionCursoModule, AnioEscolarModule, InstitucionModule, PoliticaPromocionModule, GradoModule, SeccionGradoAnioModule, HorarioModule, PeriodoAcademicoModule, EntregableModule],
  controllers: [
    EstudiantesController,
    ApoderadosController,
    DocentesController,
  ],
  providers: [EstudiantesService, ApoderadosService, DocentesService],
})
export class AppModule { }
