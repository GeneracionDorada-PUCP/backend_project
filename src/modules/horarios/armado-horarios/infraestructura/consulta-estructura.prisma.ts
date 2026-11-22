import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ConsultaEstructura } from '../dominio/puertos/consulta-estructura.js';
import type { SeccionResumen } from '../dominio/tipos/consultas.types.js';
import type { CursoDelGrado } from '../dominio/tipos/horario.types.js';

const INCLUDE_SECCION = {
  grado: { select: { nombre: true } },
  anio_escolar: { select: { activo: true } },
  espacio: { select: { id: true, nombre: true, capacidad: true } },
} satisfies Prisma.seccion_grado_anioInclude;

type SeccionConRelaciones = Prisma.seccion_grado_anioGetPayload<{
  include: typeof INCLUDE_SECCION;
}>;

function aSeccionResumen(seccion: SeccionConRelaciones): SeccionResumen {
  return {
    id: seccion.id,
    nombre: seccion.nombre,
    gradoId: seccion.grado_id,
    gradoNombre: seccion.grado.nombre,
    anioEscolarId: seccion.anio_escolar_id,
    estadoAnio: seccion.anio_escolar.activo,
    aforo: seccion.aforo,
    aulaBase: seccion.espacio,
  };
}

/**
 * @description Lee de la estructura escolar las secciones y los cursos de cada grado con sus
 * horas semanales.
 */
@Injectable()
export class ConsultaEstructuraPrisma implements ConsultaEstructura {
  constructor(private readonly prisma: PrismaService) {}

  async obtenerSeccion(seccionId: string): Promise<SeccionResumen | null> {
    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id: seccionId },
      include: INCLUDE_SECCION,
    });
    return seccion ? aSeccionResumen(seccion) : null;
  }

  async listarSecciones(anioEscolarId: string, gradoId?: string): Promise<SeccionResumen[]> {
    const secciones = await this.prisma.seccion_grado_anio.findMany({
      where: { anio_escolar_id: anioEscolarId, ...(gradoId ? { grado_id: gradoId } : {}) },
      include: INCLUDE_SECCION,
      orderBy: [{ grado: { nombre: 'asc' } }, { nombre: 'asc' }],
    });
    return secciones.map(aSeccionResumen);
  }

  /**
   * Los cursos del grado vigentes en el año, con la misma regla del catálogo de Configuración
   * académica: en un año cerrado cuentan los que seguían vigentes entonces; en los demás, solo los
   * que no se han eliminado ni terminado.
   */
  async cursosDelGrado(gradoId: string, anioEscolarId: string): Promise<CursoDelGrado[]> {
    const registros = await this.prisma.$queryRaw<
      Array<{ id: string; nombre: string; horas_semanas: number }>
    >`
      SELECT cc.id, cc.nombre, cc.horas_semanas
      FROM componente_grado cg
      JOIN componente_curricular cc ON cc.id = cg.componente_curricular_id
      JOIN anio_escolar a ON a.id = ${anioEscolarId}::uuid
      WHERE cg.grado_id = ${gradoId}::uuid
        AND cc.anio_inicio <= a.anio
        AND (
          (a.activo::text = 'CERRADO' AND (cc.anio_fin IS NULL OR cc.anio_fin >= a.anio))
          OR (a.activo::text <> 'CERRADO' AND cc.anio_fin IS NULL AND cc.fecha_eliminacion IS NULL)
        )
      ORDER BY cc.nombre ASC`;

    return registros.map((registro) => ({
      componenteId: registro.id,
      nombre: registro.nombre,
      horasSemanales: registro.horas_semanas,
    }));
  }

  async nombresDeCursos(componenteIds: readonly string[]): Promise<ReadonlyMap<string, string>> {
    if (componenteIds.length === 0) {
      return new Map();
    }
    const cursos = await this.prisma.componente_curricular.findMany({
      where: { id: { in: [...componenteIds] } },
      select: { id: true, nombre: true },
    });
    return new Map(cursos.map((curso) => [curso.id, curso.nombre]));
  }
}
