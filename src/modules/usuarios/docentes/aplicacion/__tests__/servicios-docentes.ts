import type { LoggerService } from '../../../../../common/logger/logger.service.js';
import type { PrismaService } from '../../../../../prisma/prisma.service.js';
import { RepositorioCargaDocentePrisma } from '../../infraestructura/repositorio-carga-docente.prisma.js';
import { RepositorioDocentesPrisma } from '../../infraestructura/repositorio-docentes.prisma.js';
import { AsignacionesDocenteService } from '../asignaciones-docente.service.js';
import { DocentesService } from '../docentes.service.js';
import { TutoriasDocenteService } from '../tutorias-docente.service.js';

/** Arma los tres servicios de docentes sobre un Prisma simulado, para probar las reglas junto con las consultas. */
export function crearServiciosDocentes(prisma: unknown, logger: LoggerService) {
  const cliente = prisma as PrismaService;
  const docentes = new RepositorioDocentesPrisma(cliente);
  const carga = new RepositorioCargaDocentePrisma(cliente);
  const asignaciones = new AsignacionesDocenteService(carga, docentes, logger);
  return {
    servicio: new DocentesService(docentes, asignaciones, logger),
    asignaciones,
    tutorias: new TutoriasDocenteService(carga, docentes, logger),
  };
}
