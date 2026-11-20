import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ConsultaOcupacionEspacio } from '../dominio/puertos/consulta-ocupacion-espacio.js';
import type { OcupacionEspacio } from '../dominio/tipos/horario.types.js';
import { aDiaSemana } from './mapeadores.js';

const SELECCION_BLOQUE = {
  dia_semana: true,
  franja_horaria_id: true,
  espacio_id: true,
  asignacion_curso: {
    select: {
      horario: {
        select: { seccion_grado_anio: { select: { id: true, espacio_id: true } } },
      },
    },
  },
} satisfies Prisma.bloque_horarioSelect;

/**
 * @description Lee en qué franjas están ocupados los espacios por las demás secciones del año. Cada clase
 * ocupa su espacio propio o, si no lo tiene, el aula base de su sección.
 */
@Injectable()
export class ConsultaOcupacionEspacioPrisma implements ConsultaOcupacionEspacio {
  constructor(private readonly prisma: PrismaService) {}

  async delAnio(anioEscolarId: string, excluirSeccionId: string): Promise<OcupacionEspacio[]> {
    const bloques = await this.prisma.bloque_horario.findMany({
      where: {
        asignacion_curso: {
          horario: {
            seccion_grado_anio: { anio_escolar_id: anioEscolarId, id: { not: excluirSeccionId } },
          },
        },
        OR: [
          { espacio_id: { not: null } },
          { asignacion_curso: { horario: { seccion_grado_anio: { espacio_id: { not: null } } } } },
        ],
      },
      select: SELECCION_BLOQUE,
    });

    return bloques.flatMap((bloque) => {
      const seccion = bloque.asignacion_curso.horario.seccion_grado_anio;
      const espacioId = bloque.espacio_id ?? seccion.espacio_id;
      return espacioId
        ? [
            {
              espacioId,
              seccionId: seccion.id,
              dia: aDiaSemana(bloque.dia_semana),
              franjaId: bloque.franja_horaria_id,
            },
          ]
        : [];
    });
  }
}
