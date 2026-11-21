import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const YEAR = 2026;
const OUT = 'docs/snapshots/academico-2026-5a.json';

try {
  const year = await db.anio_escolar.findFirstOrThrow({
    where: { anio: YEAR },
    select: {
      id: true,
      anio: true,
      activo: true,
      num_periodos: true,
      fecha_inicio: true,
      fecha_fin: true,
      periodo_academico: { orderBy: { orden: 'asc' } },
    },
  });
  const section = await db.seccion_grado_anio.findFirstOrThrow({
    where: { anio_escolar_id: year.id, nombre: 'A', grado: { nombre: '5to de Secundaria' } },
    include: {
      grado: true,
      horario: true,
      matricula: {
        include: {
          estudiante: { include: { persona: true, estudiante_apoderado: { include: { apoderado: { include: { persona: true } } } } } },
        },
      },
    },
  });
  const matriculaIds = section.matricula.map(({ id }) => id);
  const horarioId = section.horario?.id;
  const assignments = await db.asignacion_curso.findMany({
    where: { horario_id: horarioId },
    include: {
      docente_componente: { include: { docente: { include: { persona: true } }, componente_curricular: { include: { area_curricular: true } } } },
      estado_asignacion_periodo: true,
      entregable: { include: { evidencia: true } },
      bloque_horario: true,
    },
  });
  const assignmentIds = assignments.map(({ id }) => id);
  const curricularComponents = await db.componente_curricular.findMany({
    where: { id: { in: assignments.map(({ componente_curricular_id }) => componente_curricular_id) } },
    include: {
      area_curricular: true,
      componente_grado: { include: { grado: true, componente_grado_competencia: { include: { competencia: { include: { area_curricular: true } } } } } },
    },
  });
  const snapshot = {
    snapshotType: 'LOGICAL_READ_ONLY',
    createdAt: new Date().toISOString(),
    purpose: 'Repetir B3/B4, consolidación anual AC-H26 y situación de matrícula AC-H27 para 5A',
    source: { yearId: year.id, sectionId: section.id },
    year,
    section,
    assignments,
    curricularComponents,
    notesByPeriod: await db.nota_competencia_periodo.findMany({ where: { matricula_id: { in: matriculaIds }, periodo_academico_id: { in: year.periodo_academico.map(({ id }) => id) } }, include: { competencia: true, periodo_academico: true, nivel_logro: true } }),
    annualNotes: await db.nota_competencia_anual.findMany({ where: { matricula_id: { in: matriculaIds } }, include: { competencia: true, nivel_logro: true } }),
    exonerations: await db.exoneracion.findMany({ where: { matricula_id: { in: matriculaIds } }, include: { area_curricular: true, competencia: true, entregable: true } }),
    evidenceOutsideAssignments: await db.evidencia.findMany({ where: { matricula_id: { in: matriculaIds }, entregable: { asignacion_curso_id: { notIn: assignmentIds } } } }),
    reproducibility: {
      sectionKey: '5A',
      currentEnrollmentCount: matriculaIds.length,
      recommendedStudentCodes: ['QA26-AP1', 'QA26-BAL1', 'QA26-FLO1'],
      preserveExistingB1B2: true,
      requiredForB3B4: ['periodos 3 y 4 abiertos secuencialmente', 'una competencia sin resultado en B1/B2', 'resultado CALIFICADO válido en B3 y B4'],
    },
  };
  await mkdir('docs/snapshots', { recursive: true });
  await writeFile(OUT, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(JSON.stringify({ mode: 'READ_ONLY_EXPORT', output: OUT, sectionId: section.id, matriculas: matriculaIds.length, assignments: assignments.length, notes: snapshot.notesByPeriod.length, evidence: assignments.reduce((n, a) => n + a.entregable.reduce((m, e) => m + e.evidencia.length, 0), 0), exonerations: snapshot.exonerations.length }, null, 2));
} finally {
  await db.$disconnect();
}
