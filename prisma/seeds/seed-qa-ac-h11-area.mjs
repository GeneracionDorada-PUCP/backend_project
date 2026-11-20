import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

/**
 * Fixture QA para AC-H11 / AC-H25: consolidación colegiada por competencia.
 *
 * Crea únicamente asignaciones y árboles de entregables para Física, Química y
 * Biología en 5.º A de 2026-II. Reutiliza docentes, componentes, horario y
 * matrículas existentes; no registra evidencias, notas, asistencia ni pagos.
 *
 * Seguridad:
 * - Sin --apply: solo preflight y plan de escrituras.
 * - Las escrituras requieren --apply y QA_SEED_ALLOW_WRITES=1.
 * - --cleanup elimina únicamente IDs de esta fixture y se detiene si existen
 *   evidencias, notas o estados modificados durante las pruebas.
 */

const IDS = {
  anio: '32b035fd-f6f4-4310-a2aa-2b9cf61b00a2',
  seccion: '3494713c-8140-494e-a247-06cc07b1a67d',
  grado: '6485f533-fbae-4db6-8122-d7ac596b351c',
  horario: '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc001',
  periodo: '04600086-31a2-40d7-abd7-9843694bde08',
  area: 'c204b00c-15d5-4a52-ad7c-73b8a9dad1d7',
  competencia: '0430e332-82e3-4f27-a0dd-0081a37c12fa',
  cursos: {
    FISICA: {
      codigo: 'FIS-01',
      componente: '01c52b04-53d6-4615-ab92-5664f14411e4',
      docente: 'dc539553-f966-4452-ac7d-1f6b94bf9eb2',
      asignacion: '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc002',
    },
    QUIMICA: {
      codigo: 'CYT-QUIM',
      componente: '815aca2b-8167-4e90-b20f-411493c1514c',
      docente: 'd7f18f55-4b40-4e36-8f6c-27099afb0495',
      asignacion: '6c6b8f55-41ee-4bcb-8ab2-6d95f4efc002',
    },
    BIOLOGIA: {
      codigo: 'CYT-BIO',
      componente: '99ea90af-6154-41a3-af0e-ea462aa6fe57',
      docente: 'ee978105-a614-4e1b-b0d5-4478685eca22',
      asignacion: '7c6b8f55-41ee-4bcb-8ab2-6d95f4efc002',
    },
  },
};

for (const curso of Object.values(IDS.cursos)) {
  curso.padre = `${curso.asignacion.slice(0, 8)}-11a1-4bcb-8ab2-6d95f4efc001`;
  curso.hojas = [
    `${curso.asignacion.slice(0, 8)}-11a1-4bcb-8ab2-6d95f4efc011`,
    `${curso.asignacion.slice(0, 8)}-11a1-4bcb-8ab2-6d95f4efc012`,
  ];
}

const prisma = new PrismaClient();
const applying = process.argv.includes('--apply');
const cleaning = process.argv.includes('--cleanup');

function fail(message) {
  throw new Error(`[QA AC-H11 abortado] ${message}`);
}

function targetDeliverables(curso) {
  return [
    {
      id: curso.padre,
      asignacion_curso_id: curso.asignacion,
      entregable_padre_id: null,
      competencia_id: IDS.competencia,
      titulo: `QA_AC_H11_${curso.codigo}_C1`,
      peso_componente: 100,
    },
    {
      id: curso.hojas[0],
      asignacion_curso_id: curso.asignacion,
      entregable_padre_id: curso.padre,
      competencia_id: null,
      titulo: `QA_AC_H11_${curso.codigo}_Hoja_A`,
      peso_componente: 50,
    },
    {
      id: curso.hojas[1],
      asignacion_curso_id: curso.asignacion,
      entregable_padre_id: curso.padre,
      competencia_id: null,
      titulo: `QA_AC_H11_${curso.codigo}_Hoja_B`,
      peso_componente: 50,
    },
  ];
}

const FISICA_EXISTENTE = {
  padre: '158100e8-71f3-44d1-a749-ca59e40d29df',
  hojas: [
    '5e08792f-43a2-4f69-9b63-7fc98723e878',
    '6c76928b-6dc1-4675-8d9e-a2c4acd75a9c',
    '5952e17b-b4d9-41da-9ab6-9cc1dcd02a5a',
  ],
};

async function preflight(db, { allowDependencies = false } = {}) {
  const [year, section, period, horario, competencia] = await Promise.all([
    db.anio_escolar.findUnique({ where: { id: IDS.anio }, select: { id: true, anio: true, activo: true } }),
    db.seccion_grado_anio.findUnique({ where: { id: IDS.seccion }, select: { id: true, nombre: true, grado_id: true, anio_escolar_id: true } }),
    db.periodo_academico.findUnique({ where: { id: IDS.periodo }, select: { id: true, anio_escolar_id: true, orden: true, estado: true } }),
    db.horario.findUnique({ where: { id: IDS.horario }, select: { id: true, seccion_grado_anio_id: true, estado: true } }),
    db.competencia.findUnique({ where: { id: IDS.competencia }, select: { id: true, area_curricular_id: true, nombre: true } }),
  ]);

  if (!year || year.anio !== 2026 || !year.activo) fail('El año objetivo no es 2026 ACTIVO.');
  if (!section || section.anio_escolar_id !== IDS.anio || section.grado_id !== IDS.grado || section.nombre !== 'A') {
    fail('La sección objetivo no coincide con 5.º A de 2026.');
  }
  if (!period || period.anio_escolar_id !== IDS.anio || period.orden !== 2 || period.estado !== 'ABIERTO') {
    fail('El periodo objetivo no es Bimestre II ABIERTO de 2026.');
  }
  if (!horario || horario.seccion_grado_anio_id !== IDS.seccion || horario.estado !== 'BORRADOR') {
    fail('El horario QA existente no coincide o no está BORRADOR.');
  }
  if (!competencia || competencia.area_curricular_id !== IDS.area || competencia.id !== IDS.competencia) {
    fail('La competencia C1 no pertenece a Ciencia y Tecnología.');
  }

  const plan = [];
  for (const [nombre, curso] of Object.entries(IDS.cursos)) {
    const [component, teacher, relation, assignment] = await Promise.all([
      db.componente_curricular.findUnique({ where: { id: curso.componente }, select: { id: true, codigo: true, nombre: true, area_curricular_id: true } }),
      db.docente.findUnique({
        where: { id: curso.docente },
        select: {
          id: true,
          codigo_docente: true,
          activo: true,
          persona: {
            select: {
              cuenta_usuario: {
                select: {
                  id: true,
                  estado: true,
                  cuenta_rol: { select: { rol: { select: { nombre: true } } } },
                },
              },
            },
          },
        },
      }),
      db.docente_componente.findUnique({ where: { docente_id_componente_curricular_id: { docente_id: curso.docente, componente_curricular_id: curso.componente } }, select: { docente_id: true, componente_curricular_id: true } }),
      db.asignacion_curso.findUnique({ where: { id: curso.asignacion }, select: { id: true, horario_id: true, docente_id: true, componente_curricular_id: true } }),
    ]);
    const roles = teacher?.persona.cuenta_usuario?.cuenta_rol.map((item) => item.rol.nombre) ?? [];
    if (!component || component.codigo !== curso.codigo || component.area_curricular_id !== IDS.area) fail(`${nombre}: componente no coincide con el catálogo esperado.`);
    if (!teacher || !teacher.activo || teacher.persona.cuenta_usuario?.estado !== 'ACTIVA' || !roles.includes('Docente')) fail(`${nombre}: docente sin cuenta Docente activa.`);
    if (!relation) fail(`${nombre}: falta la relación docente_componente.`);
    if (assignment && (assignment.horario_id !== IDS.horario || assignment.docente_id !== curso.docente || assignment.componente_curricular_id !== curso.componente)) fail(`${nombre}: el ID de asignación QA está ocupado por otra relación.`);
    if (!assignment && curso.codigo === 'FIS-01') fail('La asignación QA de Física esperada no existe; no se crea ni modifica en esta fixture.');

    const deliverables = curso.codigo === 'FIS-01' ? [] : targetDeliverables(curso);
    if (curso.codigo === 'FIS-01') {
      const existingPhysics = await db.entregable.findMany({
        where: { id: { in: [FISICA_EXISTENTE.padre, ...FISICA_EXISTENTE.hojas] }, asignacion_curso_id: curso.asignacion, periodo_academico_id: IDS.periodo },
        select: { id: true, competencia_id: true, estado: true, entregable_padre_id: true },
      });
      if (existingPhysics.length !== 4 || !existingPhysics.some((item) => item.id === FISICA_EXISTENTE.padre && item.competencia_id === IDS.competencia)) {
        fail('La fixture existente de Física no coincide; se detiene para no duplicar ni modificar sus entregables.');
      }
    }
    for (const target of deliverables) {
      const existing = await db.entregable.findUnique({ where: { id: target.id }, select: { id: true, asignacion_curso_id: true, periodo_academico_id: true, titulo: true, entregable_padre_id: true, competencia_id: true, peso_componente: true } });
      if (existing && (existing.asignacion_curso_id !== target.asignacion_curso_id || existing.periodo_academico_id !== IDS.periodo || existing.titulo !== target.titulo || existing.entregable_padre_id !== target.entregable_padre_id || existing.competencia_id !== target.competencia_id || Number(existing.peso_componente) !== target.peso_componente)) fail(`El entregable QA ${target.id} ya está ocupado o tiene datos distintos.`);
    }
    plan.push({ nombre, curso, component, teacher, relation, assignment, deliverables });
  }

  const assignments = plan.filter((item) => item.assignment).map((item) => item.assignment.id);
  const [evidences, periodNotes, annualNotes, obligations, attendance] = await Promise.all([
    db.evidencia.count({ where: { entregable_id: { in: plan.flatMap((item) => item.deliverables.map((d) => d.id)) } } }),
    db.nota_competencia_periodo.count({ where: { periodo_academico_id: IDS.periodo } }),
    db.nota_competencia_anual.count({ where: { matricula: { anio_escolar_id: IDS.anio } } }),
    db.obligacion_pago.count({ where: { matricula: { anio_escolar_id: IDS.anio, seccion_grado_anio_id: IDS.seccion } } }),
    db.registro_asistencia.count({ where: { matricula: { anio_escolar_id: IDS.anio, seccion_grado_anio_id: IDS.seccion } } }),
  ]);
  if (!allowDependencies && evidences !== 0) fail(`Ya existen ${evidences} evidencias sobre los entregables QA.`);

  return { year, section, period, horario, competencia, plan, effects: { assignments, evidences, periodNotes, annualNotes, obligations, attendance } };
}

async function apply(db, plan) {
  if (process.env.QA_SEED_ALLOW_WRITES !== '1') fail('Para escribir se requiere QA_SEED_ALLOW_WRITES=1 además de --apply.');
  await db.$transaction(async (tx) => {
    for (const item of plan.plan) {
      if (item.assignment) continue;
      if (!item.assignment) {
        await tx.asignacion_curso.create({ data: { id: item.curso.asignacion, horario_id: IDS.horario, docente_id: item.curso.docente, componente_curricular_id: item.curso.componente } });
      }
      await tx.estado_asignacion_periodo.upsert({
        where: { asignacion_curso_id_periodo_academico_id: { asignacion_curso_id: item.curso.asignacion, periodo_academico_id: IDS.periodo } },
        create: { asignacion_curso_id: item.curso.asignacion, periodo_academico_id: IDS.periodo, estado: 'EN_PROCESO' },
        update: { estado: 'EN_PROCESO', finalizado_por_id: null, fecha_finalizacion: null },
      });
      for (const deliverable of item.deliverables) {
        await tx.entregable.create({ data: { ...deliverable, periodo_academico_id: IDS.periodo, descripcion: 'Fixture QA AC-H11; registrar evidencias desde la pantalla.' , estado: 'HABILITADO' } });
      }
    }
  }, { isolationLevel: 'Serializable' });
}

async function cleanup(db, plan) {
  if (process.env.QA_SEED_ALLOW_WRITES !== '1') fail('Para limpiar se requiere QA_SEED_ALLOW_WRITES=1 además de --cleanup.');
  const ids = plan.plan.flatMap((item) => [item.curso.asignacion, ...item.deliverables.map((d) => d.id)]);
  const [evidences, periodNotes] = await Promise.all([
    db.evidencia.count({ where: { entregable_id: { in: ids } } }),
    db.nota_competencia_periodo.count({ where: { periodo_academico_id: IDS.periodo } }),
  ]);
  const states = await db.estado_asignacion_periodo.findMany({ where: { asignacion_curso_id: { in: plan.plan.map((item) => item.curso.asignacion) }, periodo_academico_id: IDS.periodo }, select: { asignacion_curso_id: true, estado: true, finalizado_por_id: true } });
  if (evidences !== 0 || states.some((state) => state.estado !== 'EN_PROCESO' || state.finalizado_por_id)) fail(`Limpieza detenida: existen evidencias (${evidences}) o estados modificados por pruebas.`);
  await db.$transaction(async (tx) => {
    await tx.entregable.deleteMany({ where: { id: { in: plan.plan.flatMap((item) => item.deliverables.map((d) => d.id)) } } });
    await tx.estado_asignacion_periodo.deleteMany({ where: { asignacion_curso_id: { in: plan.plan.filter((item) => !item.assignment).map((item) => item.curso.asignacion) }, periodo_academico_id: IDS.periodo } });
    await tx.asignacion_curso.deleteMany({ where: { id: { in: plan.plan.filter((item) => !item.assignment).map((item) => item.curso.asignacion) } } });
  }, { isolationLevel: 'Serializable' });
  console.log(JSON.stringify({ mode: 'CLEANUP_COMPLETED', evidences, periodNotes }, null, 2));
}

try {
  if (applying && cleaning) fail('Usa solo una operación: --apply o --cleanup.');
  const plan = await preflight(prisma, { allowDependencies: cleaning });
  if (cleaning) await cleanup(prisma, plan);
  else {
    console.log(JSON.stringify({ mode: applying ? 'APPLY_REQUESTED' : 'PLAN_ONLY', writes: applying ? 'requires QA_SEED_ALLOW_WRITES=1' : 'none', creates: plan.plan.filter((item) => !item.assignment).map((item) => ({ curso: item.nombre, asignacion: item.curso.asignacion, entregables: item.deliverables.map((d) => d.id) })), reuses: { horario: IDS.horario, docentes: plan.plan.map((item) => item.teacher.codigo_docente), competencia: plan.competencia.nombre }, effects: plan.effects }, null, 2));
    if (applying) await apply(prisma, plan);
  }
} finally {
  await prisma.$disconnect();
}
