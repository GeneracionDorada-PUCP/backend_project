import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ConsultaEspacios } from '../dominio/puertos/consulta-espacios.js';
import type { EspacioResumen } from '../dominio/tipos/consultas.types.js';

function aEspacioResumen(registro: Prisma.espacioGetPayload<object>): EspacioResumen {
  return {
    id: registro.id,
    nombre: registro.nombre,
    tipo: registro.tipo,
    capacidad: registro.capacidad,
    activo: registro.activo,
  };
}

/**
 * @description Lee los espacios (aulas y salas) para ofrecerlos y validarlos al armar un horario.
 */
@Injectable()
export class ConsultaEspaciosPrisma implements ConsultaEspacios {
  constructor(private readonly prisma: PrismaService) {}

  async obtener(espacioId: string): Promise<EspacioResumen | null> {
    const registro = await this.prisma.espacio.findUnique({ where: { id: espacioId } });
    return registro ? aEspacioResumen(registro) : null;
  }

  async obtenerVarios(espacioIds: readonly string[]): Promise<EspacioResumen[]> {
    if (espacioIds.length === 0) {
      return [];
    }
    const registros = await this.prisma.espacio.findMany({
      where: { id: { in: [...espacioIds] } },
    });
    return registros.map(aEspacioResumen);
  }

  async listarActivos(): Promise<EspacioResumen[]> {
    const registros = await this.prisma.espacio.findMany({
      where: { activo: true },
      orderBy: { nombre: 'asc' },
    });
    return registros.map(aEspacioResumen);
  }
}
