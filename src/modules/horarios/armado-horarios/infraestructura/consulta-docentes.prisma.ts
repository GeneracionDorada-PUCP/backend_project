import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ConsultaDocentes } from '../dominio/puertos/consulta-docentes.js';
import type { DocenteResumen } from '../dominio/tipos/consultas.types.js';

function nombreCompleto(persona: { nombres: string; apellido_paterno: string }): string {
  return `${persona.nombres} ${persona.apellido_paterno}`;
}

/**
 * @description Lee los docentes: quiénes están habilitados para un curso (solo activos) y los
 * nombres a mostrar de los que ya figuran en un horario.
 */
@Injectable()
export class ConsultaDocentesPrisma implements ConsultaDocentes {
  constructor(private readonly prisma: PrismaService) {}

  async habilitadosPara(componenteId: string): Promise<DocenteResumen[]> {
    const registros = await this.prisma.docente_componente.findMany({
      where: {
        componente_curricular_id: componenteId,
        docente: { activo: true, persona: { fecha_eliminacion: null } },
      },
      include: { docente: { include: { persona: true } } },
    });

    return registros
      .map((registro) => ({
        id: registro.docente.id,
        nombre: nombreCompleto(registro.docente.persona),
        disponible: true,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  async resumenes(docenteIds: readonly string[]): Promise<DocenteResumen[]> {
    if (docenteIds.length === 0) {
      return [];
    }

    const docentes = await this.prisma.docente.findMany({
      where: { id: { in: [...docenteIds] } },
      include: { persona: true },
    });
    return docentes.map((docente) => ({
      id: docente.id,
      nombre: nombreCompleto(docente.persona),
      disponible: docente.activo && docente.persona.fecha_eliminacion === null,
    }));
  }
}
