import { ConflictException } from '@nestjs/common';
import { Prisma, estado_asignacion_periodo_enum } from '@prisma/client';
import type { PrismaService } from '../../../../prisma/prisma.service.js';

/** Bloqueo lógico compartido por finalización y escrituras académicas. */
export const BLOQUEO_ASIGNACION_PERIODO = 3909;

type ClientePrisma = Prisma.TransactionClient | PrismaService;

export function claveAsignacionPeriodo(
  asignacionCursoId: string,
  periodoAcademicoId: string,
): string {
  return `${asignacionCursoId}:${periodoAcademicoId}`;
}

export async function bloquearAsignacionPeriodo(
  tx: Prisma.TransactionClient,
  asignacionCursoId: string,
  periodoAcademicoId: string,
  modo: 'SHARE' | 'UPDATE' = 'SHARE',
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(
    ${BLOQUEO_ASIGNACION_PERIODO}::int,
    hashtext(${claveAsignacionPeriodo(asignacionCursoId, periodoAcademicoId)})
  )`;

  if (modo === 'UPDATE') {
    await tx.$executeRaw`SELECT id FROM asignacion_curso WHERE id = ${asignacionCursoId}::uuid FOR UPDATE`;
    await tx.$executeRaw`SELECT id FROM periodo_academico WHERE id = ${periodoAcademicoId}::uuid FOR UPDATE`;
    return;
  }

  await tx.$executeRaw`SELECT id FROM asignacion_curso WHERE id = ${asignacionCursoId}::uuid FOR SHARE`;
  await tx.$executeRaw`SELECT id FROM periodo_academico WHERE id = ${periodoAcademicoId}::uuid FOR SHARE`;
}

/** La ausencia de fila equivale a EN_PROCESO. */
export async function asegurarAsignacionPeriodoNoFinalizada(
  tx: ClientePrisma,
  asignacionCursoId: string,
  periodoAcademicoId: string,
): Promise<void> {
  const estado = await tx.estado_asignacion_periodo.findUnique({
    where: {
      asignacion_curso_id_periodo_academico_id: {
        asignacion_curso_id: asignacionCursoId,
        periodo_academico_id: periodoAcademicoId,
      },
    },
    select: { estado: true },
  });

  if (estado?.estado === estado_asignacion_periodo_enum.FINALIZADO) {
    throw new ConflictException(
      'La asignación de curso está FINALIZADA para este periodo y no admite modificaciones',
    );
  }
}
