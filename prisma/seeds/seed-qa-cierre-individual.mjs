import 'dotenv/config';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';

/**
 * Fixture mínima para probar la lógica individual de promoción.
 *
 * No abre/cierra periodos, no crea entregables, evidencias ni notas de periodo.
 * Solo prepara NotaCompetenciaAnual para una matrícula QA existente. La
 * consolidación anual global se prueba con el recorrido transversal documentado
 * en el runbook, no con este fixture.
 *
 * Modos:
 *   node prisma/seeds/seed-qa-cierre-individual.mjs
 *   QA_SEED_ALLOW_WRITES=1 node prisma/seeds/seed-qa-cierre-individual.mjs --apply
 *   QA_SEED_ALLOW_WRITES=1 node prisma/seeds/seed-qa-cierre-individual.mjs --cleanup
 */

const IDS = {
  anio: '32b035fd-f6f4-4310-a2aa-2b9cf61b00a2',
  seccion: '3494713c-8140-494e-a247-06cc07b1a67d',
  matricula: '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc031',
};

const prisma = new PrismaClient();
const applying = process.argv.includes('--apply');
const cleaning = process.argv.includes('--cleanup');

function fail(message) {
  throw new Error(`[QA AC-CIERRE individual abortado] ${message}`);
}

function deterministicUuid(input) {
  const digest = crypto.createHash('sha1').update(`qa-ac-cierre:${input}`).digest();
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = digest.toString('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function preflight(db) {
  const [year, enrollment, level] = await Promise.all([
    db.anio_escolar.findUnique({
      where: { id: IDS.anio },
      select: { id: true, anio: true, activo: true, politica_promocion_id: true },
    }),
    db.matricula.findUnique({
      where: { id: IDS.matricula },
      select: {
        id: true,
        anio_escolar_id: true,
        seccion_grado_anio_id: true,
        estado: true,
        estudiante: { select: { codigo_estudiante: true, persona: { select: { nombres: true } } } },
        seccion_grado_anio: { select: { grado_id: true, nombre: true, grado: { select: { nombre: true } } } },
      },
    }),
    db.nivel_logro.findUnique({ where: { nombre: 'A' }, select: { id: true, nombre: true, valor_ordinal: true } }),
  ]);

  if (!year || year.anio !== 2026 || year.activo !== 'ACTIVO') fail('El año QA esperado no es 2026 ACTIVO.');
  if (!enrollment || enrollment.anio_escolar_id !== IDS.anio || enrollment.seccion_grado_anio_id !== IDS.seccion || enrollment.estado !== 'CONFIRMADA') {
    fail('La matrícula QA no coincide con 5.º A de 2026 o no está CONFIRMADA.');
  }
  if (!level) fail('No existe el nivel de logro A.');

  const rows = await db.componente_grado_competencia.findMany({
    where: {
      grado_id: enrollment.seccion_grado_anio.grado_id,
      competencia: { fecha_eliminacion: null },
      componente_grado: {
        componente_curricular: {
          area_curricular_id: { not: null },
        },
      },
    },
    select: { competencia: { select: { id: true, nombre: true } } },
  });
  const competencies = [...new Map(rows.map(({ competencia }) => [competencia.id, competencia])).values()];
  const ids = competencies.map(({ id }) => deterministicUuid(`${IDS.matricula}:${id}`));
  const existing = await db.nota_competencia_anual.findMany({
    where: { matricula_id: IDS.matricula, competencia_id: { in: competencies.map(({ id }) => id) } },
    select: { id: true, competencia_id: true, nivel_logro_id: true },
  });
  const existingByCompetency = new Map(existing.map((row) => [row.competencia_id, row]));
  const creates = competencies
    .filter(({ id }) => !existingByCompetency.has(id))
    .map((competencia) => ({
      id: deterministicUuid(`${IDS.matricula}:${competencia.id}`),
      matricula_id: IDS.matricula,
      competencia_id: competencia.id,
      nivel_logro_id: level.id,
      valor_ordinal_final: level.valor_ordinal,
    }));

  return { year, enrollment, level, competencies, existing, creates, ids };
}

async function apply(db, plan) {
  if (process.env.QA_SEED_ALLOW_WRITES !== '1') fail('Para escribir se requiere QA_SEED_ALLOW_WRITES=1.');
  await db.$transaction(async (tx) => {
    for (const row of plan.creates) {
      await tx.nota_competencia_anual.create({ data: row });
    }
  });
}

async function cleanup(db, plan) {
  if (process.env.QA_SEED_ALLOW_WRITES !== '1') fail('Para limpiar se requiere QA_SEED_ALLOW_WRITES=1.');
  const promotion = await db.resultado_promocion.findUnique({ where: { matricula_id: IDS.matricula }, select: { matricula_id: true } });
  if (promotion) fail('Limpieza detenida: primero elimina o revierte el resultado_promocion creado durante la prueba, porque el seed no lo creó.');
  const rows = await db.nota_competencia_anual.findMany({ where: { id: { in: plan.ids } }, select: { id: true, matricula_id: true } });
  if (rows.some((row) => row.matricula_id !== IDS.matricula)) {
    fail('Limpieza detenida: uno de los IDs QA fue modificado o reutilizado.');
  }
  await db.nota_competencia_anual.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
}

try {
  if (applying && cleaning) fail('Usa solo --apply o --cleanup.');
  const plan = await preflight(prisma);
  console.log(JSON.stringify({
    mode: applying ? 'APPLY_REQUESTED' : cleaning ? 'CLEANUP_REQUESTED' : 'PLAN_ONLY',
    writes: applying || cleaning ? 'requiere QA_SEED_ALLOW_WRITES=1' : 'none',
    target: { anio: plan.year.anio, seccion: plan.enrollment.seccion_grado_anio.nombre, matricula: plan.enrollment.id, estudiante: plan.enrollment.estudiante.codigo_estudiante },
    competencies: plan.competencies.length,
    creates: plan.creates,
    existing: plan.existing,
    impact: 'Solo nota_competencia_anual QA; no modifica periodos, entregables, evidencias, matrículas ni promoción.',
  }, null, 2));
  if (applying) await apply(prisma, plan);
  if (cleaning) await cleanup(prisma, plan);
} finally {
  await prisma.$disconnect();
}
