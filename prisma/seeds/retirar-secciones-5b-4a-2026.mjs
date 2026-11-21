import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const APPLY = process.argv.includes('--apply');
const CONFIRMED = process.argv.includes('--confirm=RETIRAR-5B-4A-2026');
const YEAR = 2026;

function fail(message) { throw new Error(`[RETIRAR 5B/4A ${YEAR}] ${message}`); }

async function plan(client) {
  const year = await client.anio_escolar.findFirst({ where: { anio: YEAR }, select: { id: true, anio: true } });
  if (!year) fail('No existe el año 2026.');
  const sections = await client.seccion_grado_anio.findMany({
    where: { anio_escolar_id: year.id, OR: [{ nombre: 'B', grado: { nombre: '5to de Secundaria' } }, { nombre: 'A', grado: { nombre: '4to de Secundaria' } }] },
    select: { id: true, nombre: true, grado: { select: { nombre: true } }, horario: { select: { id: true } } },
  });
  if (sections.length !== 2) fail(`Se esperaban exactamente 5B y 4A; se encontraron ${sections.length}.`);
  const fiveA = await client.seccion_grado_anio.findFirst({ where: { anio_escolar_id: year.id, nombre: 'A', grado: { nombre: '5to de Secundaria' } }, select: { id: true } });
  if (!fiveA) fail('No se encontró 5A; se detiene para proteger el escenario que debe conservarse.');
  const sectionIds = sections.map(({ id }) => id);
  const horarioIds = sections.flatMap(({ horario }) => horario ? [horario.id] : []);
  const assignments = await client.asignacion_curso.findMany({ where: { horario_id: { in: horarioIds } }, select: { id: true } });
  const assignmentIds = assignments.map(({ id }) => id);
  const matriculas = await client.matricula.findMany({ where: { anio_escolar_id: year.id, seccion_grado_anio_id: { in: sectionIds } }, select: { id: true } });
  const matriculaIds = matriculas.map(({ id }) => id);
  const counts = {
    sections: sections.length,
    schedules: horarioIds.length,
    assignments: assignmentIds.length,
    matriculas: matriculaIds.length,
    deliverables: await client.entregable.count({ where: { asignacion_curso_id: { in: assignmentIds } } }),
    evidence: await client.evidencia.count({ where: { OR: [{ matricula_id: { in: matriculaIds } }, { entregable: { asignacion_curso_id: { in: assignmentIds } } }] } }),
    periodNotes: await client.nota_competencia_periodo.count({ where: { matricula_id: { in: matriculaIds } } }),
    annualNotes: await client.nota_competencia_anual.count({ where: { matricula_id: { in: matriculaIds } } }),
    exonerations: await client.exoneracion.count({ where: { matricula_id: { in: matriculaIds } } }),
    attendance: await client.registro_asistencia.count({ where: { matricula_id: { in: matriculaIds } } }),
    promotionResults: await client.resultado_promocion.count({ where: { matricula_id: { in: matriculaIds } } }),
    obligations: await client.obligacion_pago.count({ where: { matricula_id: { in: matriculaIds } } }),
    payments: await client.pago_transaccion.count({ where: { obligacion_pago: { matricula_id: { in: matriculaIds } } } }),
    sectionCharges: await client.cobro_seccion.count({ where: { seccion_grado_anio_id: { in: sectionIds } } }),
  };
  return { year, fiveA, sections, sectionIds, horarioIds, assignmentIds, matriculaIds, counts };
}

async function apply(planData) {
  const { sectionIds, horarioIds, assignmentIds, matriculaIds } = planData;
  await db.$transaction(async (tx) => {
    await tx.evidencia.deleteMany({ where: { OR: [{ matricula_id: { in: matriculaIds } }, { entregable: { asignacion_curso_id: { in: assignmentIds } } }] } });
    await tx.nota_competencia_periodo.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.nota_competencia_anual.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.exoneracion.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.resultado_promocion.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.registro_asistencia.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    const obligationIds = (await tx.obligacion_pago.findMany({ where: { matricula_id: { in: matriculaIds } }, select: { id: true } })).map(({ id }) => id);
    await tx.pago_transaccion.deleteMany({ where: { obligacion_pago_id: { in: obligationIds } } });
    await tx.obligacion_pago.deleteMany({ where: { id: { in: obligationIds } } });
    await tx.estado_asignacion_periodo.deleteMany({ where: { asignacion_curso_id: { in: assignmentIds } } });
    await tx.entregable.deleteMany({ where: { asignacion_curso_id: { in: assignmentIds } } });
    await tx.bloque_horario.deleteMany({ where: { horario_id: { in: horarioIds } } });
    await tx.asignacion_curso.deleteMany({ where: { id: { in: assignmentIds } } });
    await tx.cobro_seccion.deleteMany({ where: { seccion_grado_anio_id: { in: sectionIds } } });
    await tx.horario.deleteMany({ where: { id: { in: horarioIds } } });
    await tx.matricula.deleteMany({ where: { id: { in: matriculaIds } } });
    await tx.seccion_grado_anio.deleteMany({ where: { id: { in: sectionIds } } });
  }, { timeout: 120000 });
}

try {
  if (APPLY && (!CONFIRMED || process.env.QA_SEED_ALLOW_WRITES !== '1')) fail('Para aplicar se requiere --apply, --confirm=RETIRAR-5B-4A-2026 y QA_SEED_ALLOW_WRITES=1.');
  const data = await plan(db);
  console.log(JSON.stringify({ mode: APPLY ? 'APPLY' : 'PLAN_ONLY', preserveSectionId: data.fiveA.id, sections: data.sections, counts: data.counts }, null, 2));
  if (APPLY) {
    await apply(data);
    const remaining = await db.seccion_grado_anio.findMany({ where: { anio_escolar_id: data.year.id }, select: { id: true, nombre: true, grado: { select: { nombre: true } } } });
    if (!remaining.some(({ id }) => id === data.fiveA.id)) fail('VERIFICACIÓN FALLIDA: 5A ya no existe.');
    if (remaining.some(({ nombre, grado }) => (nombre === 'B' && grado.nombre === '5to de Secundaria') || (nombre === 'A' && grado.nombre === '4to de Secundaria'))) fail('VERIFICACIÓN FALLIDA: 5B o 4A todavía existe.');
    console.log(JSON.stringify({ mode: 'APPLIED', preserved5A: true, remainingSections: remaining }, null, 2));
  }
} finally { await db.$disconnect(); }
