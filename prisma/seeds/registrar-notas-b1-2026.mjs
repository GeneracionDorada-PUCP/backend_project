import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const APPLY = process.argv.includes('--apply');
const CONFIRMED = process.argv.includes('--confirm=NOTAS-B1');
const YEAR = 2026;
const LEVEL_VALUE = { AD: 19, A: 16, B: 12, C: 8 };

const STUDENTS = {
  'QA26-AP1': { section: '5A', M1: 'A', M2: 'A', C1: 'A', C2: 'B', EF1: 'A', EF2: 'A' },
  'QA26-AP2': { section: '5A', M1: 'B', M2: 'A', C1: 'A', C2: 'A', EF1: 'B', EF2: 'A' },
  'QA26-BAL1': { section: '5A', M1: 'AD', M2: 'A', C1: 'B', C2: 'A', EF1: 'AD', EF2: 'A' },
  'QA26-FLO1': { section: '5A', M1: 'C', M2: 'B', C1: 'B', C2: 'B', EF1: 'B', EF2: 'B' },
  'QA26-AP3': { section: '5B', M1: 'A', M2: 'A', C1: 'A', C2: 'A', EF1: 'A', EF2: 'A' },
  'QA26-BAL2': { section: '5B', M1: 'B', M2: 'B', C1: 'B', C2: 'A', EF1: null, EF2: null },
  'QA26-FLO2': { section: '5B', M1: 'A', M2: 'AD', C1: 'AD', C2: 'A', EF1: 'B', EF2: 'A' },
  'QA26-AP4': { section: '4A', M1: 'B', M2: 'A', C1: 'A', C2: 'B', EF1: 'A', EF2: 'B' },
  'QA26-AP5': { section: '4A', M1: 'A', M2: 'B', C1: 'A', C2: 'A', EF1: null, EF2: null },
  'QA26-BAL3': { section: '4A', M1: 'C', M2: 'B', C1: 'B', C2: 'C', EF1: 'B', EF2: 'C' },
};

function fail(message) {
  throw new Error(`[NOTAS B1 ${YEAR}] ${message}`);
}

function guardWrites() {
  if (APPLY && (!CONFIRMED || process.env.QA_SEED_ALLOW_WRITES !== '1')) {
    fail('Para aplicar se requiere --apply, --confirm=NOTAS-B1 y QA_SEED_ALLOW_WRITES=1.');
  }
}

function one(rows, label) {
  if (rows.length !== 1) fail(`${label}: se esperaba una coincidencia y hay ${rows.length}.`);
  return rows[0];
}

function sectionKey(section) {
  return `${Number.parseInt(section.grado.nombre, 10)}${section.nombre}`;
}

async function resolve() {
  const year = one(
    await db.anio_escolar.findMany({
      where: { anio: YEAR },
      select: { id: true, periodo_academico: { where: { orden: 1 }, select: { id: true, estado: true } } },
    }),
    `año ${YEAR}`,
  );
  const period = one(year.periodo_academico, 'B1');
  if (period.estado !== 'ABIERTO') fail(`B1 no está abierto; estado actual: ${period.estado}.`);

  const students = await db.estudiante.findMany({
    where: { codigo_estudiante: { in: Object.keys(STUDENTS) } },
    select: {
      id: true,
      codigo_estudiante: true,
      matricula: { where: { anio_escolar_id: year.id, estado: 'CONFIRMADA' }, select: { id: true, seccion_grado_anio_id: true } },
    },
  });
  const studentByCode = new Map(students.map((row) => [row.codigo_estudiante, row]));
  for (const code of Object.keys(STUDENTS)) {
    const student = studentByCode.get(code);
    if (!student || student.matricula.length !== 1) fail(`${code} no tiene exactamente una matrícula confirmada 2026.`);
  }

  const deliverables = await db.entregable.findMany({
    where: { periodo_academico_id: period.id, fecha_eliminacion: null },
    select: {
      id: true,
      titulo: true,
      estado: true,
      competencia_id: true,
      asignacion_curso_id: true,
      asignacion_curso: {
        select: {
          docente_componente: { select: { componente_curricular: { select: { nombre: true } } } },
          horario: { select: { seccion_grado_anio: { select: { nombre: true, grado: { select: { nombre: true } } } } } },
        },
      },
    },
  });
  const plannedTitles = new Set([
    'Práctica 1', 'Práctica 2', 'Evaluación de Física', 'Evaluación de Química',
    'Evaluación de Biología', 'Evaluación motriz 1', 'Evaluación motriz 2',
    'Práctica de trigonometría', 'Práctica de estadística', 'Proyecto de robótica',
  ]);
  const rows = deliverables.filter((row) => plannedTitles.has(row.titulo));
  if (rows.length !== 20) fail(`Se esperaban 20 entregables B1 del escenario y hay ${rows.length}.`);

  const levels = await db.nivel_logro.findMany({ where: { nombre: { in: ['AD', 'A', 'B', 'C'] } }, select: { id: true, nombre: true } });
  const levelByName = new Map(levels.map((row) => [row.nombre, row]));
  for (const name of Object.keys(LEVEL_VALUE)) if (!levelByName.has(name)) fail(`Falta el nivel de logro ${name}.`);

  const evidence = await db.evidencia.findMany({
    where: { entregable_id: { in: rows.map((row) => row.id) } },
    select: { id: true, matricula_id: true, entregable_id: true, nota_original: true, nivel_logro_id: true, estado: true },
  });
  const evidenceByKey = new Map(evidence.map((row) => [`${row.matricula_id}|${row.entregable_id}`, row]));
  const expected = [];
  for (const deliverable of rows) {
    const section = deliverable.asignacion_curso.horario.seccion_grado_anio;
    const sectionName = sectionKey(section);
    const course = deliverable.asignacion_curso.docente_componente.componente_curricular.nombre;
    const competency = deliverable.competencia_id;
    const competencyKey = competencyKeyFor(course, competency, sectionName);
    for (const [code, values] of Object.entries(STUDENTS)) {
      if (values.section !== sectionName) continue;
      const levelName = values[competencyKey];
      const matricula = studentByCode.get(code).matricula[0];
      const existing = evidenceByKey.get(`${matricula.id}|${deliverable.id}`);
      if (levelName === null) {
        if (existing) fail(`${code} tiene evidencia en ${deliverable.titulo}, pero está exonerado.`);
        continue;
      }
      expected.push({ deliverable, matriculaId: matricula.id, code, levelName, existing });
    }
  }
  for (const row of expected) {
    const level = levelByName.get(row.levelName);
    if (row.existing && (Number(row.existing.nota_original) !== LEVEL_VALUE[row.levelName] || row.existing.nivel_logro_id !== level.id || row.existing.estado !== 'CALIFICADA')) {
      fail(`${row.code} / ${row.deliverable.titulo}: evidencia existente con valores diferentes.`);
    }
  }
  return { period, rows, expected, levelByName };
}

function competencyKeyFor(course, competencyId, section) {
  if (course === 'Cálculo' || course === 'Trigonometría') return competencyId === 'bbf4441b-f162-43ce-8621-561e20be8a62' ? 'M1' : 'M2';
  if (course === 'Estadística') return 'M2';
  if (course === 'Educación Física') return competencyId === 'd0d5375a-755c-4aa1-8641-3d654774c4fe' ? 'EF1' : 'EF2';
  if (course === 'Química' || (course === 'Biología' && section === '4A')) return 'C2';
  return 'C1';
}

async function apply({ rows, expected, levelByName }) {
  await db.$transaction(async (tx) => {
    await tx.entregable.updateMany({ where: { id: { in: rows.map((row) => row.id) } }, data: { estado: 'HABILITADO' } });
    for (const row of expected) {
      const level = levelByName.get(row.levelName);
      await tx.evidencia.upsert({
        where: { matricula_id_entregable_id: { matricula_id: row.matriculaId, entregable_id: row.deliverable.id } },
        create: { matricula_id: row.matriculaId, entregable_id: row.deliverable.id, nivel_logro_id: level.id, nota_original: LEVEL_VALUE[row.levelName], estado: 'CALIFICADA' },
        update: { nivel_logro_id: level.id, nota_original: LEVEL_VALUE[row.levelName], estado: 'CALIFICADA', fecha_modificacion: new Date() },
      });
    }
  }, { timeout: 120000 });
}

try {
  guardWrites();
  const resolved = await resolve();
  const pending = resolved.expected.filter((row) => !row.existing).length;
  console.log(JSON.stringify({
    mode: APPLY ? 'APPLY' : 'PLAN_ONLY',
    year: YEAR,
    period: { orden: 1, estado: resolved.period.estado },
    deliverablesEnabled: resolved.rows.length,
    evidenceExpected: resolved.expected.length,
    evidencePending: pending,
    exoneratedEvidenceSkipped: 4,
    numericMapping: LEVEL_VALUE,
    createsPeriodNotes: 0,
    createsAnnualNotes: 0,
  }, null, 2));
  if (APPLY) await apply(resolved);
} finally {
  await db.$disconnect();
}
