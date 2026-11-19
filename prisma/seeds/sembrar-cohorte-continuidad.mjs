import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const APPLY = process.argv.includes('--apply');
const CONFIRMED = process.argv.includes('--confirm=CONTINUIDAD');

const STUDENTS = [
  ['CONT26-AP1', 'hijo1Apoderado', 'test.apoderado@colegio.edu.pe'],
  ['CONT26-AP2', 'hijo2Apoderado', 'test.apoderado@colegio.edu.pe'],
  ['CONT26-AP3', 'hijo3Apoderado', 'test.apoderado@colegio.edu.pe'],
  ['CONT26-AP4', 'hijo4Apoderado', 'test.apoderado@colegio.edu.pe'],
  ['CONT26-AP5', 'hijo5Apoderado', 'test.apoderado@colegio.edu.pe'],
  ['CONT26-BAL1', 'hijo1Balvare', 'balvare89@gmail.com'],
  ['CONT26-BAL2', 'hijo2Balvare', 'balvare89@gmail.com'],
  ['CONT26-BAL3', 'hijo3Balvare', 'balvare89@gmail.com'],
  ['CONT26-FLO1', 'hijo1Flores', 'flores@colegio.edu.pe'],
  ['CONT26-FLO2', 'hijo2Flores', 'flores@colegio.edu.pe'],
];

function fail(message) {
  throw new Error(`[COHORTE CONTINUIDAD] ${message}`);
}

function guardWrites() {
  if (APPLY && (!CONFIRMED || process.env.QA_SEED_ALLOW_WRITES !== '1')) {
    fail('Para aplicar se requiere --apply, --confirm=CONTINUIDAD y QA_SEED_ALLOW_WRITES=1.');
  }
}

async function resolve() {
  const emails = [...new Set(STUDENTS.map(([, , email]) => email))];
  const accounts = await db.cuenta_usuario.findMany({
    where: { correo_acceso: { in: emails } },
    select: {
      correo_acceso: true,
      estado: true,
      persona: { select: { apoderado: { select: { id: true } } } },
    },
  });
  const byEmail = new Map(accounts.map((row) => [row.correo_acceso, row]));
  for (const email of emails) {
    const account = byEmail.get(email);
    if (!account) fail(`No existe la cuenta del apoderado ${email}.`);
    if (!account.persona?.apoderado?.[0]?.id) fail(`${email} no tiene registro de apoderado.`);
  }

  const existing = await db.estudiante.findMany({
    where: { codigo_estudiante: { in: STUDENTS.map(([code]) => code) } },
    select: {
      id: true,
      codigo_estudiante: true,
      persona: { select: { nombres: true, dni: true } },
      matricula: { select: { id: true, anio_escolar: { select: { anio: true } } } },
      estudiante_apoderado: { select: { apoderado: { select: { persona: { select: { correo: true } } } } } },
    },
  });
  const byCode = new Map(existing.map((row) => [row.codigo_estudiante, row]));
  for (const [code, alias, email] of STUDENTS) {
    const row = byCode.get(code);
    if (row && row.matricula.length) fail(`${code} ya tiene matrícula; se detiene para no contaminar cierres.`);
    if (row && !row.estudiante_apoderado.some(({ apoderado }) => apoderado.persona.correo === email)) {
      fail(`${code} existe, pero no está vinculado al apoderado esperado ${email}.`);
    }
    if (row && row.persona.nombres !== alias) fail(`${code} existe con un nombre distinto (${row.persona.nombres}).`);
  }
  return { byEmail, byCode };
}

async function apply({ byEmail, byCode }) {
  await db.$transaction(async (tx) => {
    for (const [code, alias, email] of STUDENTS) {
      if (byCode.has(code)) continue;
      const apoderadoId = byEmail.get(email).persona.apoderado[0].id;
      const persona = await tx.persona.create({
        data: {
          nombres: alias,
          apellido_paterno: 'CONTINUIDAD',
          apellido_materno: 'QA',
          dni: code,
          fecha_nacimiento: new Date('2012-01-01T00:00:00.000Z'),
        },
        select: { id: true },
      });
      const estudiante = await tx.estudiante.create({
        data: { persona_id: persona.id, codigo_estudiante: code },
        select: { id: true },
      });
      await tx.estudiante_apoderado.create({
        data: { estudiante_id: estudiante.id, apoderado_id: apoderadoId, parentesco: 'PADRE', es_principal: true },
      });
    }
  });
}

try {
  guardWrites();
  const resolved = await resolve();
  const pending = STUDENTS.filter(([code]) => !resolved.byCode.has(code)).length;
  console.log(JSON.stringify({
    mode: APPLY ? 'APPLY' : 'PLAN_ONLY',
    cohort: 'CONTINUIDAD',
    students: STUDENTS.map(([code, alias, guardian]) => ({ code, alias, guardian })),
    pendingCreates: pending,
    existingReusable: STUDENTS.length - pending,
    createsMatriculas: 0,
    createsSections: 0,
    createsNotes: 0,
    createsDeliverables: 0,
  }, null, 2));
  if (APPLY) await apply(resolved);
} finally {
  await db.$disconnect();
}
