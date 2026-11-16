import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ConsultaOcupacionDocente } from '../dominio/puertos/consulta-ocupacion-docente.js';
import type { OcupacionDocente } from '../dominio/tipos/horario.types.js';
import { aDiaSemana } from './mapeadores.js';

/** Lo que se lee de cada bloque ocupado: su día y franja, y el docente y la sección del horario. */
const SELECCION_BLOQUE = {
  dia_semana: true,
  franja_horaria_id: true,
  asignacion_curso: {
    select: { docente_id: true, horario: { select: { seccion_grado_anio_id: true } } },
  },
} satisfies Prisma.bloque_horarioSelect;

/**
 * @description Lee las franjas que los docentes ocupan en los horarios de las demás secciones del
 * mismo año, sean borradores o aprobados.
 */
@Injectable()
export class ConsultaOcupacionDocentePrisma implements ConsultaOcupacionDocente {
  constructor(private readonly prisma: PrismaService) {}

  async deDocentes(
    docenteIds: readonly string[],
    anioEscolarId: string,
    excluirSeccionId: string,
  ): Promise<OcupacionDocente[]> {
    if (docenteIds.length === 0) {
      return [];
    }

    const bloques = await this.prisma.bloque_horario.findMany({
      where: {
        asignacion_curso: {
          docente_id: { in: [...docenteIds] },
          horario: {
            seccion_grado_anio_id: { not: excluirSeccionId },
            seccion_grado_anio: { anio_escolar_id: anioEscolarId },
          },
        },
      },
      select: SELECCION_BLOQUE,
    });

    return bloques.map((bloque) => ({
      docenteId: bloque.asignacion_curso.docente_id,
      seccionId: bloque.asignacion_curso.horario.seccion_grado_anio_id,
      dia: aDiaSemana(bloque.dia_semana),
      franjaId: bloque.franja_horaria_id,
    }));
  }
}
