import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { BLOQUEO_ASIGNACION_PERIODO } from '../../finalizacion-asignacion-periodo/aplicacion/bloqueo-asignacion-periodo.js';

export interface ContextoEntregable {
  asignacionCursoId: string;
  periodoAcademicoId: string;
}

/** Namespace separado de los bloqueos de Horarios (7001/7002). Las colisiones de hash
 * solo serializan contextos adicionales; no reducen la protección.
 */
export const BLOQUEO_ENTREGABLES = BLOQUEO_ASIGNACION_PERIODO;

/** Todas las escrituras AC09/AC10 toman los mismos bloqueos ANTES de validar.
 * READ COMMITTED obtiene datos recientes después de esperar el advisory lock.
 * Bloquear solo las filas existentes no protege la inserción de nuevos hijos.
 */
export async function transaccionEntregables<T>(
  prisma: PrismaService,
  contextos: ContextoEntregable[],
  operacion: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const claves = [
    ...new Set(contextos.map((c) => `${c.asignacionCursoId}:${c.periodoAcademicoId}`)),
  ].sort();
  const periodos = [...new Set(contextos.map((c) => c.periodoAcademicoId))].sort();
  const asignaciones = [...new Set(contextos.map((c) => c.asignacionCursoId))].sort();
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
        for (const clave of claves) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${BLOQUEO_ENTREGABLES}::int, hashtext(${clave}))`;
        }
        // Evita cambios de titularidad/contexto y cierres de periodo/año entre validar y escribir.
        await tx.$executeRaw(Prisma.sql`SELECT id FROM asignacion_curso
        WHERE id IN (${Prisma.join(asignaciones.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR SHARE`);
        await tx.$executeRaw(Prisma.sql`SELECT id FROM periodo_academico
        WHERE id IN (${Prisma.join(periodos.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR SHARE`);
        await tx.$executeRaw(Prisma.sql`SELECT id FROM anio_escolar
        WHERE id IN (SELECT anio_escolar_id FROM periodo_academico
          WHERE id IN (${Prisma.join(periodos.map((id) => Prisma.sql`${id}::uuid`))})) ORDER BY id FOR SHARE`);
        return operacion(tx);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 15000,
      },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (['P2028', 'P2034'].includes(error.code) ||
        (error.code === 'P2010' && ['55P03', '40P01'].includes(String(error.meta?.code))))
    ) {
      throw new ConflictException(
        'Otra operación está modificando el contexto académico. Actualiza y vuelve a intentarlo.',
      );
    }
    throw error;
  }
}
