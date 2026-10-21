import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { NivelLogroEntity } from '../dominio/nivel-logro.entity.js';

/**
 * @description Consulta del catálogo oficial de niveles de logro (AD, A, B, C)
 */
@Injectable()
export class NivelesLogroService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lista los niveles de logro en el orden en que se muestran (de mayor a menor logro)
   */
  async findAll(): Promise<NivelLogroEntity[]> {
    const records = await this.prisma.nivel_logro.findMany({
      orderBy: { orden: 'asc' },
    });
    return records.map((record) => NivelLogroEntity.fromPrisma(record));
  }
}
