import { NotFoundException } from '@nestjs/common';
import { anio_escolar, estado_anio_escolar } from '@prisma/client';
import type { PrismaService } from '../../../prisma/prisma.service.js';

/**
 * Año escolar que consultan las pantallas financieras del administrador. Si no se indica uno,
 * se toma el año activo; si no hay, el más reciente registrado.
 *
 * @param prisma cliente de base de datos
 * @param anioEscolarId año elegido por el usuario, opcional
 * @throws NotFoundException si el año no existe o no hay ninguno registrado
 */
export async function resolverAnioEscolar(
  prisma: PrismaService,
  anioEscolarId?: string,
): Promise<anio_escolar> {
  if (anioEscolarId) {
    const anio = await prisma.anio_escolar.findUnique({ where: { id: anioEscolarId } });
    if (!anio) {
      throw new NotFoundException(`Año escolar con ID '${anioEscolarId}' no encontrado`);
    }
    return anio;
  }
  const activo = await prisma.anio_escolar.findFirst({
    where: { activo: estado_anio_escolar.ACTIVO },
    orderBy: { anio: 'desc' },
  });
  const anio = activo ?? (await prisma.anio_escolar.findFirst({ orderBy: { anio: 'desc' } }));
  if (!anio) {
    throw new NotFoundException('No hay años escolares registrados');
  }
  return anio;
}
