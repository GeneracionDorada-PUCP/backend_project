import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const APPLY = process.argv.includes('--apply');
const CONFIRMED = process.argv.includes('--confirm=B1-ENTREGABLES');
const YEAR = 2026;

const COMPETENCIES = {
  M1: 'bbf4441b-f162-43ce-8621-561e20be8a62',
  M2: 'e16b1ebe-51da-449a-948f-c5a1ccde14ab',
  C1: '0430e332-82e3-4f27-a0dd-0081a37c12fa',
  C2: '755a34c0-e4bb-4143-a737-9de4eaa1824a',
  EF1: 'd0d5375a-755c-4aa1-8641-3d654774c4fe',
  EF2: '3f74fead-4d34-4f14-b5e4-934b6d9b85d8',
};

const PLAN = {
  '5A|Cálculo': [
    ['Práctica 1', 'M1', 50],
    ['Práctica 2', 'M2', 50],
  ],
  '5B|Cálculo': [
    ['Práctica 1', 'M1', 50],
    ['Práctica 2', 'M2', 50],
  ],
  '5A|Física': [['Evaluación de Física', 'C1', 100]],
  '5B|Física': [['Evaluación de Física', 'C1', 100]],
  '5A|Química': [['Evaluación de Química', 'C2', 100]],
  '5B|Química': [['Evaluación de Química', 'C2', 100]],
  '5A|Biología': [['Evaluación de Biología', 'C1', 100]],
  '5B|Biología': [['Evaluación de Biología', 'C1', 100]],
  '5A|Educación Física': [
    ['Evaluación motriz 1', 'EF1', 50],
    ['Evaluación motriz 2', 'EF2', 50],
  ],
  '5B|Educación Física': [
    ['Evaluación motriz 1', 'EF1', 50],
    ['Evaluación motriz 2', 'EF2', 50],
  ],
  '4A|Trigonometría': [['Práctica de trigonometría', 'M1', 100]],
  '4A|Estadística': [['Práctica de estadística', 'M2', 100]],
  '4A|Robótica': [['Proyecto de robótica', 'C1', 100]],
  '4A|Biología': [['Evaluación de Biología', 'C2', 100]],
  '4A|Educación Física': [
    ['Evaluación motriz 1', 'EF1', 50],
    ['Evaluación motriz 2', 'EF2', 50],
  ],
};

function fail(message) {
  throw new Error(`[ENTREGABLES B1 ${YEAR}] ${message}`);
}

function guardWrites() {
  if (APPLY && (!CONFIRMED || process.env.QA_SEED_ALLOW_WRITES !== '1')) {
    fail('Para aplicar se requiere --apply, --confirm=B1-ENTREGABLES y QA_SEED_ALLOW_WRITES=1.');
  }
}

function one(rows, label) {
  if (rows.length !== 1) fail(`${label}: se esperaba una coincidencia y hay ${rows.length}.`);
  return rows[0];
}

async function resolve() {
  const year = one(
    await db.anio_escolar.findMany({
      where: { anio: YEAR },
      select: { id: true, anio: true, periodo_academico: { select: { id: true, orden: true, estado: true } } },
    }),
    `año ${YEAR}`,
  );
  const period = one(year.periodo_academico.filter((row) => row.orden === 1), 'B1');
  if (period.estado !== 'ABIERTO') fail(`B1 no está abierto; estado actual: ${period.estado}.`);

  const assignments = await db.asignacion_curso.findMany({
    where: { horario: { seccion_grado_anio: { anio_escolar_id: year.id } } },
    select: {
      id: true,
      docente_componente: {
        select: {
          componente_curricular: {
            select: {
              id: true,
              nombre: true,
              componente_grado: {
                select: {
                  grado_id: true,
                  componente_grado_competencia: { select: { competencia_id: true } },
                },
              },
            },
          },
        },
      },
      horario: {
        select: {
          seccion_grado_anio: {
            select: { nombre: true, grado: { select: { nombre: true, id: true } } },
          },
        },
      },
    },
  });

  const byKey = new Map();
  for (const assignment of assignments) {
    const section = assignment.horario.seccion_grado_anio;
    const grade = Number.parseInt(section.grado.nombre, 10);
    const key = `${grade}${section.nombre}|${assignment.docente_componente.componente_curricular.nombre}`;
    if (byKey.has(key)) fail(`Asignación duplicada para ${key}.`);
    byKey.set(key, { ...assignment, gradeId: section.grado.id });
  }

  const planRows = Object.entries(PLAN).flatMap(([key, rows]) => {
    const assignment = byKey.get(key);
    if (!assignment) fail(`No se encontró la asignación ${key}.`);
    return rows.map(([titulo, competenciaKey, peso]) => ({
      key,
      assignment,
      titulo,
      competenciaKey,
      competenciaId: COMPETENCIES[competenciaKey],
      peso,
    }));
  });

  for (const row of planRows) {
    const supported = row.assignment.docente_componente.componente_curricular.componente_grado
      .filter(({ grado_id }) => grado_id === row.assignment.gradeId)
      .flatMap(({ componente_grado_competencia }) => componente_grado_competencia)
      .some(({ competencia_id }) => competencia_id === row.competenciaId);
    if (!supported) fail(`${row.key}: ${row.competenciaKey} no está configurada para el curso.`);
  }

  const existing = await db.entregable.findMany({
    where: {
      periodo_academico_id: period.id,
      asignacion_curso_id: { in: [...new Set(planRows.map((row) => row.assignment.id))] },
      titulo: { in: planRows.map((row) => row.titulo) },
      fecha_eliminacion: null,
    },
    select: { id: true, asignacion_curso_id: true, titulo: true, competencia_id: true, entregable_padre_id: true, peso_componente: true, estado: true },
  });
  const existingByKey = new Map(existing.map((row) => [`${row.asignacion_curso_id}|${row.titulo}`, row]));
  for (const row of planRows) {
    const found = existingByKey.get(`${row.assignment.id}|${row.titulo}`);
    if (found && (found.competencia_id !== row.competenciaId || found.entregable_padre_id !== null || Number(found.peso_componente) !== row.peso)) {
      fail(`${row.key} / ${row.titulo}: ya existe con una configuración diferente.`);
    }
  }
  return { year, period, planRows, existingByKey };
}

async function apply({ planRows, existingByKey, period }) {
  await db.$transaction(async (tx) => {
    for (const row of planRows) {
      if (existingByKey.has(`${row.assignment.id}|${row.titulo}`)) continue;
      await tx.entregable.create({
        data: {
          asignacion_curso_id: row.assignment.id,
          periodo_academico_id: period.id,
          competencia_id: row.competenciaId,
          entregable_padre_id: null,
          titulo: row.titulo,
          descripcion: `${row.titulo} — Bimestre 1`,
          fecha_limite: null,
          peso_componente: row.peso,
          estado: 'BORRADOR',
        },
      });
    }
  });
}

try {
  guardWrites();
  const resolved = await resolve();
  const pending = resolved.planRows.filter(
    (row) => !resolved.existingByKey.has(`${row.assignment.id}|${row.titulo}`),
  );
  console.log(JSON.stringify({
    mode: APPLY ? 'APPLY' : 'PLAN_ONLY',
    year: YEAR,
    period: { orden: resolved.period.orden, estado: resolved.period.estado },
    requested: resolved.planRows.length,
    pendingCreates: pending.length,
    existingReusable: resolved.planRows.length - pending.length,
    createsEvidence: 0,
    createsPeriodNotes: 0,
    createsAnnualNotes: 0,
    deliverables: resolved.planRows.map((row) => ({
      sectionCourse: row.key,
      title: row.titulo,
      competency: row.competenciaKey,
      weight: row.peso,
    })),
  }, null, 2));
  if (APPLY) await apply(resolved);
} finally {
  await db.$disconnect();
}
