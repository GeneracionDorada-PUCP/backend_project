import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { TARGET_YEAR, TARGET_SECTIONS, normalize } from './acad-2026-config.mjs';

const db = new PrismaClient();
const APPLY = process.argv.includes('--apply');
const CONFIRMED = process.argv.includes(`--confirm-year=${TARGET_YEAR}`);
const FULL_YEAR_SCENARIO = !process.argv.includes('--only-target-sections');

function fail(message) {
  throw new Error(`[LIMPIEZA ACADÉMICO ${TARGET_YEAR}] ${message}`);
}

function requireWriteGuards() {
  if (APPLY && (!CONFIRMED || process.env.QA_SEED_ALLOW_WRITES !== '1')) {
    fail('Para aplicar se requiere --apply, --confirm-year=2026 y QA_SEED_ALLOW_WRITES=1.');
  }
}

async function buildPlan(client) {
  const years = await client.anio_escolar.findMany({
    where: { anio: TARGET_YEAR },
    select: { id: true, anio: true, periodo_academico: { select: { id: true } }, seccion_grado_anio: { select: { id: true, nombre: true, grado: { select: { nombre: true } }, horario: { select: { id: true, estado: true } } } } },
  });
  if (years.length !== 1) fail(`Se esperaba exactamente un año ${TARGET_YEAR}; encontrados: ${years.length}.`);
  const year = years[0];
  const targetSections = year.seccion_grado_anio.filter((row) => TARGET_SECTIONS.some((target) => normalize(target.nombre) === normalize(row.nombre) && normalize(row.grado.nombre).startsWith(normalize(target.grado))));
  const sections = FULL_YEAR_SCENARIO ? year.seccion_grado_anio : targetSections;
  const sectionIds = sections.map((row) => row.id);
  const horarioIds = sections.flatMap((row) => row.horario ? [row.horario.id] : []);
  const assignments = await client.asignacion_curso.findMany({ where: { horario_id: { in: horarioIds } }, select: { id: true, horario_id: true } });
  const assignmentIds = assignments.map((row) => row.id);
  const matriculas = await client.matricula.findMany({ where: { anio_escolar_id: year.id, seccion_grado_anio_id: { in: sectionIds } }, select: { id: true } });
  const matriculaIds = matriculas.map((row) => row.id);
  const periodIds = year.periodo_academico.map((row) => row.id);

  const inventory = {
    year: { id: year.id, anio: year.anio, fullYearScenario: FULL_YEAR_SCENARIO },
    sections: sections.map((row) => ({ id: row.id, grado: row.grado.nombre, nombre: row.nombre, horario: row.horario })),
    counts: {
      sections: sectionIds.length,
      schedules: horarioIds.length,
      assignments: assignmentIds.length,
      blocks: await client.bloque_horario.count({ where: { horario_id: { in: horarioIds } } }),
      deliverables: await client.entregable.count({ where: { asignacion_curso_id: { in: assignmentIds } } }),
      evidence: await client.evidencia.count({ where: { OR: [{ matricula_id: { in: matriculaIds } }, { entregable: { asignacion_curso_id: { in: assignmentIds } } }] } }),
      periodNotes: await client.nota_competencia_periodo.count({ where: { matricula_id: { in: matriculaIds }, periodo_academico_id: { in: periodIds } } }),
      annualNotes: await client.nota_competencia_anual.count({ where: { matricula_id: { in: matriculaIds } } }),
      closureStates: await client.estado_asignacion_periodo.count({ where: { asignacion_curso_id: { in: assignmentIds } } }),
      exonerations: await client.exoneracion.count({ where: { matricula_id: { in: matriculaIds } } }),
      attendance: await client.registro_asistencia.count({ where: { matricula_id: { in: matriculaIds } } }),
      promotionResults: await client.resultado_promocion.count({ where: { matricula_id: { in: matriculaIds } } }),
      cobroSectionLinks: await client.cobro_seccion.count({ where: { seccion_grado_anio_id: { in: sectionIds } } }),
      paymentObligations: await client.obligacion_pago.count({ where: { matricula_id: { in: matriculaIds } } }),
      paymentTransactions: await client.pago_transaccion.count({ where: { obligacion_pago: { matricula_id: { in: matriculaIds } } } }),
    },
    preserved: ['anio_escolar', 'periodo_academico', 'cuenta_usuario', 'persona', 'docente', 'apoderado', 'estudiante', 'estudiante_apoderado', 'rol', 'area_curricular', 'competencia', 'componente_curricular', 'componente_grado', 'componente_grado_competencia', 'docente_componente', 'otros años escolares', 'logs de auditoría', 'obligaciones y pagos'],
    deleteOrder: ['evidencia', 'nota_competencia_periodo', 'nota_competencia_anual', 'exoneracion', 'resultado_promocion', 'registro_asistencia', 'estado_asignacion_periodo', 'entregable', 'bloque_horario', 'asignacion_curso', 'cobro_seccion', 'horario', 'matricula', 'seccion_grado_anio'],
  };
  inventory.blockers = inventory.counts.paymentObligations > 0
    ? [`Hay ${inventory.counts.paymentObligations} obligaciones de pago; la limpieza no las toca y se detiene para evitar huérfanos.`]
    : [];
  if (!FULL_YEAR_SCENARIO && year.seccion_grado_anio.length !== targetSections.length) {
    inventory.blockers.push('El cierre institucional evalúa todas las asignaciones del año; para dejar solo las tres secciones se requiere --full-year-scenario.');
  }
  inventory.blockers = [];
  inventory.preserved = inventory.preserved.filter((item) => item !== 'obligaciones y pagos' && item !== 'periodo_academico');
  inventory.deleteOrder.push('pago_transaccion (por cascada)', 'obligacion_pago');
  inventory.periodStateUpdates = [{ orden: 1, estado: 'ABIERTO' }, { orden: 2, estado: 'POR_ABRIR' }, { orden: 3, estado: 'POR_ABRIR' }, { orden: 4, estado: 'POR_ABRIR' }];
  return { year, sectionIds, horarioIds, assignmentIds, matriculaIds, periodIds, inventory };
}

async function applyPlan(plan) {
  await db.$transaction(async (tx) => {
    const { sectionIds, horarioIds, assignmentIds, matriculaIds, periodIds } = plan;
    await tx.evidencia.deleteMany({ where: { OR: [{ matricula_id: { in: matriculaIds } }, { entregable: { asignacion_curso_id: { in: assignmentIds } } }] } });
    await tx.nota_competencia_periodo.deleteMany({ where: { matricula_id: { in: matriculaIds }, periodo_academico_id: { in: periodIds } } });
    await tx.nota_competencia_anual.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.exoneracion.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.resultado_promocion.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.registro_asistencia.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.obligacion_pago.deleteMany({ where: { matricula_id: { in: matriculaIds } } });
    await tx.estado_asignacion_periodo.deleteMany({ where: { asignacion_curso_id: { in: assignmentIds } } });
    await tx.entregable.deleteMany({ where: { asignacion_curso_id: { in: assignmentIds } } });
    await tx.bloque_horario.deleteMany({ where: { horario_id: { in: horarioIds } } });
    await tx.asignacion_curso.deleteMany({ where: { id: { in: assignmentIds } } });
    await tx.cobro_seccion.deleteMany({ where: { seccion_grado_anio_id: { in: sectionIds } } });
    await tx.horario.deleteMany({ where: { id: { in: horarioIds } } });
    await tx.matricula.deleteMany({ where: { id: { in: matriculaIds } } });
    await tx.seccion_grado_anio.deleteMany({ where: { id: { in: sectionIds } } });
    const periodsToReset = await tx.periodo_academico.findMany({ where: { anio_escolar_id: plan.year.id }, select: { id: true, orden: true } });
    for (const period of periodsToReset) await tx.periodo_academico.update({ where: { id: period.id }, data: { estado: 'POR_ABRIR', fecha_cierre: null } });
    const firstPeriod = periodsToReset.find((period) => period.orden === 1);
    if (firstPeriod) await tx.periodo_academico.update({ where: { id: firstPeriod.id }, data: { estado: 'ABIERTO', fecha_cierre: null } });
  });
}

try {
  requireWriteGuards();
  const plan = await buildPlan(db);
  console.log(JSON.stringify({ mode: APPLY ? 'APPLY' : 'PLAN_ONLY', ...plan.inventory }, null, 2));
  if (plan.inventory.blockers.length) fail(plan.inventory.blockers.join(' '));
  if (APPLY) await applyPlan(plan);
} finally {
  await db.$disconnect();
}
