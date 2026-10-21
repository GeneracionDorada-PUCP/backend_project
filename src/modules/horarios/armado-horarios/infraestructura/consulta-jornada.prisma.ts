import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { Jornada } from '../dominio/modelo/jornada.js';
import { ConsultaJornada } from '../dominio/puertos/consulta-jornada.js';
import { aJornada } from './mapeadores.js';

/**
 * @description Lee la jornada de un año desde `configuracion_horario`, `franja_horaria` y
 * `receso`. Si la configuración existe pero aún no tiene franjas, se considera sin jornada.
 */
@Injectable()
export class ConsultaJornadaPrisma implements ConsultaJornada {
  constructor(private readonly prisma: PrismaService) {}

  async obtenerPorAnio(anioEscolarId: string): Promise<Jornada | null> {
    const configuracion = await this.prisma.configuracion_horario.findUnique({
      where: { anio_escolar_id: anioEscolarId },
      include: { franja_horaria: { orderBy: { orden: 'asc' } }, receso: true },
    });

    if (!configuracion || configuracion.franja_horaria.length === 0) {
      return null;
    }
    return aJornada(configuracion);
  }
}
