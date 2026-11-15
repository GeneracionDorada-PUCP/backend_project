import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';

/** Tiempo que el nombre se conserva en memoria antes de volver a leerlo de la base. */
export const VIGENCIA_NOMBRE_MS = 5 * 60 * 1000;

interface NombreGuardado {
  nombre: string | null;
  venceEn: number;
}

/**
 * Entrega el nombre de la institución (la primera por nombre, porque cada despliegue atiende a un solo
 * colegio) sin consultar la base en cada visita al Home ni en cada correo. Lo comparten el endpoint
 * público y los correos; se vuelve a leer al vencer la vigencia o al invalidarlo.
 */
@Injectable()
export class NombreInstitucionService {
  private guardado: NombreGuardado | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Nombre de la institución, o `null` si todavía no hay ninguna registrada. */
  async obtener(): Promise<string | null> {
    if (this.guardado && Date.now() < this.guardado.venceEn) {
      return this.guardado.nombre;
    }
    const institucion = await this.prisma.institucion.findFirst({
      orderBy: { nombre: 'asc' },
      select: { nombre: true },
    });
    this.guardado = {
      nombre: institucion?.nombre ?? null,
      venceEn: Date.now() + VIGENCIA_NOMBRE_MS,
    };
    return this.guardado.nombre;
  }

  /** Descarta el nombre guardado: se usa cuando se crea, modifica o borra una institución. */
  invalidar(): void {
    this.guardado = null;
  }
}
