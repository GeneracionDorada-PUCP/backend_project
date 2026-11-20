import { Injectable } from '@nestjs/common';
import { estado_horario } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { DiaSemana } from '../../armado-horarios/dominio/modelo/dia-semana.js';
import {
  ConsultaMiHorario,
  type AnioConClases,
  type ClasesAprobadas,
  type CursoDelDocente,
  type SeccionDelDocente,
} from '../dominio/puertos/consulta-mi-horario.js';
import type { ClaseDelDocente } from '../dominio/tipos/mi-horario.types.js';

/**
 * @description Lee de la base lo que el docente dicta en horarios aprobados. Cada lectura filtra por el
 * docente y por `horario.estado = PUBLICADO`; no hay forma de pedir clases de otro ni de un borrador.
 */
@Injectable()
export class ConsultaMiHorarioPrisma implements ConsultaMiHorario {
  constructor(private readonly prisma: PrismaService) {}

  async docenteDeLaCuenta(cuentaId: string): Promise<{ id: string; activo: boolean } | null> {
    return this.prisma.docente.findFirst({
      where: { persona: { cuenta_usuario: { id: cuentaId } } },
      select: { id: true, activo: true },
    });
  }

  async aniosConClasesAprobadas(docenteId: string): Promise<AnioConClases[]> {
    const anios = await this.prisma.anio_escolar.findMany({
      where: {
        seccion_grado_anio: {
          some: {
            horario: {
              estado: estado_horario.PUBLICADO,
              asignacion_curso: { some: { docente_id: docenteId } },
            },
          },
        },
      },
      select: { id: true, anio: true, activo: true },
      orderBy: { anio: 'desc' },
    });
    return anios.map((a) => ({ id: a.id, anio: a.anio, activo: a.activo }));
  }

  async clasesAprobadas(docenteId: string, anioEscolarId: string): Promise<ClasesAprobadas> {
    return aClasesAprobadas(await this.leerAsignaciones(docenteId, anioEscolarId));
  }

  /** Una sola lectura con todo lo que la pantalla necesita: bloques, curso, sección y fecha. */
  private leerAsignaciones(docenteId: string, anioEscolarId: string): Promise<FilaAsignacion[]> {
    return this.prisma.asignacion_curso.findMany({
      where: {
        docente_id: docenteId,
        horario: {
          estado: estado_horario.PUBLICADO,
          seccion_grado_anio: { anio_escolar_id: anioEscolarId },
        },
      },
      select: SELECCION_ASIGNACION,
    });
  }
}

const ESPACIO = { select: { id: true, nombre: true } } as const;

const SELECCION_ASIGNACION = {
  componente_curricular_id: true,
  docente_componente: { select: { componente_curricular: { select: { nombre: true } } } },
  horario: {
    select: {
      fecha_publicacion: true,
      seccion_grado_anio: {
        select: { id: true, nombre: true, grado: { select: { nombre: true } }, espacio: ESPACIO },
      },
    },
  },
  bloque_horario: {
    select: { dia_semana: true, franja_horaria_id: true, espacio: ESPACIO },
  },
} as const;

/** Fila de `asignacion_curso` con lo que se lee de ella. */
interface FilaAsignacion {
  componente_curricular_id: string;
  docente_componente: { componente_curricular: { nombre: string } };
  horario: {
    fecha_publicacion: Date | null;
    seccion_grado_anio: {
      id: string;
      nombre: string;
      grado: { nombre: string };
      espacio?: { id: string; nombre: string } | null;
    };
  };
  bloque_horario: Array<{
    dia_semana: string;
    franja_horaria_id: string;
    espacio?: { id: string; nombre: string } | null;
  }>;
}

/** Pasa las filas leídas al dominio: ignora las asignaciones sin bloques y no repite cursos ni secciones. */
function aClasesAprobadas(asignaciones: readonly FilaAsignacion[]): ClasesAprobadas {
  const conClases = asignaciones.filter((a) => a.bloque_horario.length > 0);
  const clases = conClases.map(aClaseDelDocente);

  return {
    clases,
    cursos: sinRepetir(
      conClases.map((a) => ({
        componenteId: a.componente_curricular_id,
        nombre: a.docente_componente.componente_curricular.nombre,
      })),
      (curso: CursoDelDocente) => curso.componenteId,
    ),
    secciones: sinRepetir(
      conClases.map((a) => ({
        id: a.horario.seccion_grado_anio.id,
        nombre: a.horario.seccion_grado_anio.nombre,
        gradoNombre: a.horario.seccion_grado_anio.grado.nombre,
      })),
      (seccion: SeccionDelDocente) => seccion.id,
    ),
    fechaUltimaAprobacion: fechaMasReciente(conClases.map((a) => a.horario.fecha_publicacion)),
  };
}

function aClaseDelDocente(a: FilaAsignacion): ClaseDelDocente {
  return {
    seccionId: a.horario.seccion_grado_anio.id,
    componenteId: a.componente_curricular_id,
    aulaBase: a.horario.seccion_grado_anio.espacio ?? null,
    bloques: a.bloque_horario.map((b) => ({
      dia: b.dia_semana as DiaSemana,
      franjaId: b.franja_horaria_id,
      espacio: b.espacio ?? null,
    })),
  };
}

/** Conserva la primera aparición de cada elemento, en el orden en que llegaron. */
function sinRepetir<T>(elementos: readonly T[], clave: (elemento: T) => string): T[] {
  const vistos = new Map<string, T>();
  for (const elemento of elementos) {
    if (!vistos.has(clave(elemento))) {
      vistos.set(clave(elemento), elemento);
    }
  }
  return [...vistos.values()];
}

function fechaMasReciente(fechas: readonly (Date | null)[]): Date | null {
  const validas = fechas.filter((f): f is Date => f !== null);
  return validas.length === 0 ? null : new Date(Math.max(...validas.map((f) => f.getTime())));
}
