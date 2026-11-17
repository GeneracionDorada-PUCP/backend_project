import { Injectable } from '@nestjs/common';
import { estado_anio_escolar, estado_matricula } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  ConsultaMatriculaVigente,
  type MatriculasVigentes,
} from '../dominio/consulta-matricula-vigente.js';

const ESTADOS_VIGENTES = [estado_matricula.PENDIENTE, estado_matricula.CONFIRMADA];

@Injectable()
export class ConsultaMatriculaVigentePrisma extends ConsultaMatriculaVigente {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async deEstudiantes(estudianteIds: readonly string[]): Promise<MatriculasVigentes> {
    if (estudianteIds.length === 0) {
      return { hayAnioActivo: true, vigentes: new Set() };
    }

    const anio = await this.prisma.anio_escolar.findFirst({
      where: { activo: estado_anio_escolar.ACTIVO },
      select: { id: true },
    });
    if (anio === null) {
      return { hayAnioActivo: false, vigentes: new Set() };
    }

    const matriculas = await this.prisma.matricula.findMany({
      where: {
        anio_escolar_id: anio.id,
        estudiante_id: { in: [...estudianteIds] },
        estado: { in: ESTADOS_VIGENTES },
      },
      select: { estudiante_id: true },
    });
    return {
      hayAnioActivo: true,
      vigentes: new Set(matriculas.map((matricula) => matricula.estudiante_id)),
    };
  }
}
