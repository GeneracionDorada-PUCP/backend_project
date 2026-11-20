import type { Prisma } from '@prisma/client';
import { AsignacionCursoEntity } from '../dominio/modelo/asignacion-curso.entity.js';
import { BloqueHorarioEntity } from '../dominio/modelo/bloque-horario.entity.js';
import { DiaSemana } from '../dominio/modelo/dia-semana.js';
import { EstadoHorario } from '../dominio/modelo/estado-horario.js';
import { HorarioEntity } from '../dominio/modelo/horario.entity.js';
import { Jornada } from '../dominio/modelo/jornada.js';

/** Datos que se leen de Prisma para reconstruir un horario completo. */
export const INCLUDE_HORARIO = {
  asignacion_curso: { include: { bloque_horario: true } },
} satisfies Prisma.horarioInclude;

export type HorarioConRelaciones = Prisma.horarioGetPayload<{ include: typeof INCLUDE_HORARIO }>;

export type ConfiguracionConRelaciones = Prisma.configuracion_horarioGetPayload<{
  include: { franja_horaria: true; receso: true };
}>;

/**
 * Convierte una columna TIME de Prisma (una fecha del 1 de enero de 1970 en UTC) en `HH:mm`.
 */
export function formatearHora(hora: Date): string {
  return hora.toISOString().slice(11, 16);
}

export function aDiaSemana(dia: string): DiaSemana {
  return DiaSemana[dia as keyof typeof DiaSemana];
}

export function aHorario(registro: HorarioConRelaciones): HorarioEntity {
  return new HorarioEntity({
    id: registro.id,
    seccionId: registro.seccion_grado_anio_id,
    estado: EstadoHorario[registro.estado],
    aprobadoPorId: registro.aprobado_por_id,
    fechaAprobacion: registro.fecha_publicacion,
    version: registro.fecha_modificacion.toISOString(),
    asignaciones: registro.asignacion_curso.map(
      (asignacion) =>
        new AsignacionCursoEntity(
          asignacion.componente_curricular_id,
          asignacion.docente_id,
          asignacion.bloque_horario.map(
            (bloque) =>
              new BloqueHorarioEntity(
                aDiaSemana(bloque.dia_semana),
                bloque.franja_horaria_id,
                bloque.id,
                bloque.espacio_id ?? null,
              ),
          ),
          asignacion.id,
        ),
    ),
  });
}

export function aJornada(configuracion: ConfiguracionConRelaciones): Jornada {
  return new Jornada(
    configuracion.franja_horaria.map((franja) => ({
      id: franja.id,
      orden: franja.orden,
      horaInicio: formatearHora(franja.hora_inicio),
      horaFin: formatearHora(franja.hora_fin),
    })),
    configuracion.receso.map((receso) => ({
      despuesDeHora: receso.despues_de_hora_pedagogica,
      duracionMin: receso.duracion,
    })),
  );
}
