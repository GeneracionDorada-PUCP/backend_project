import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

/**
 * Fixture QA aislada para AC-H09, AC-H10 y AC-H16.
 *
 * Seguridad:
 * - Por defecto solo ejecuta preflight de lectura.
 * - Las escrituras requieren --apply y QA_SEED_ALLOW_WRITES=1.
 * - No crea bloques, entregables, notas, evidencias ni obligaciones de pago.
 * - Nunca actualiza registros existentes: si encuentra una colisión, aborta.
 */

const IDS = {
  anio: '32b035fd-f6f4-4310-a2aa-2b9cf61b00a2',
  seccion: '3494713c-8140-494e-a247-06cc07b1a67d',
  componente: '01c52b04-53d6-4615-ab92-5664f14411e4',
  docente: 'dc539553-f966-4452-ac7d-1f6b94bf9eb2',
  horario: '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc001',
  asignacion: '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc002',
  personas: [
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc011',
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc012',
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc013',
  ],
  estudiantes: [
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc021',
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc022',
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc023',
  ],
  matriculas: [
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc031',
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc032',
    '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc033',
  ],
};

const STUDENTS = IDS.personas.map((personaId, index) => ({
  personaId,
  estudianteId: IDS.estudiantes[index],
  matriculaId: IDS.matriculas[index],
  nombres: `QA_AC_ESTUDIANTE_${String(index + 1).padStart(2, '0')}`,
  dni: `QA_AC_2026_${String(index + 1).padStart(2, '0')}`,
  codigo: `QA_AC_2026_5A_${String(index + 1).padStart(2, '0')}`,
}));

const prisma = new PrismaClient();
const applying = process.argv.includes('--apply');
const cleaning = process.argv.includes('--cleanup');

function fail(message) {
  throw new Error(`[QA seed abortado] ${message}`);
}

async function preflight(db, { allowFixtureDependencies = false } = {}) {
  const year = await db.anio_escolar.findUnique({
    where: { id: IDS.anio },
    select: { id: true, anio: true, activo: true },
  });
  if (!year || year.anio !== 2026) fail('El año objetivo no es el año escolar 2026 esperado.');

  const section = await db.seccion_grado_anio.findUnique({
    where: { id: IDS.seccion },
    select: { id: true, nombre: true, grado: { select: { nombre: true } }, anio_escolar_id: true },
  });
  if (!section || section.anio_escolar_id !== IDS.anio || section.nombre !== 'A' || section.grado.nombre !== '5to de Secundaria') {
    fail('La sección objetivo no coincide exactamente con 5.º A de 2026.');
  }

  const periods = await db.periodo_academico.findMany({
    where: { anio_escolar_id: IDS.anio },
    orderBy: { orden: 'asc' },
    select: { id: true, orden: true, estado: true, fecha_inicio: true, fecha_fin: true },
  });
  const b2 = periods.find((period) => period.orden === 2);
  if (!b2 || b2.estado !== 'ABIERTO') fail('El segundo bimestre no está ABIERTO; no se prepara el escenario.');

  const evaluation = await db.configuracion_evaluacion.findUnique({
    where: { anio_escolar_id: IDS.anio },
    select: { tipo_registro: true, valor_minimo: true, valor_maximo: true, equivalencia_nivel_logro: { select: { id: true } } },
  });
  if (!evaluation || evaluation.tipo_registro !== 'CUANTITATIVO' || Number(evaluation.valor_minimo) !== 0 || Number(evaluation.valor_maximo) !== 20 || evaluation.equivalencia_nivel_logro.length !== 4) {
    fail('El régimen 2026 no coincide con CUANTITATIVO 0–20 y cuatro equivalencias.');
  }

  const teacher = await db.docente.findUnique({
    where: { id: IDS.docente },
    select: { id: true, codigo_docente: true, activo: true, persona: { select: { cuenta_usuario: { select: { id: true, estado: true, cuenta_rol: { select: { rol: { select: { nombre: true } } } } } } } }, docente_componente: { where: { componente_curricular_id: IDS.componente }, select: { componente_curricular_id: true } } },
  });
  const roles = teacher?.persona.cuenta_usuario?.cuenta_rol.map((item) => item.rol.nombre) ?? [];
  if (!teacher || teacher.codigo_docente !== 'DOC-2027-231' || !teacher.activo || teacher.docente_componente.length !== 1 || teacher.persona.cuenta_usuario?.estado !== 'ACTIVA' || !roles.includes('Docente')) {
    fail('DOC-2027-231 no tiene cuenta activa, rol Docente y relación docente_componente con FIS-01.');
  }

  const component = await db.componente_curricular.findUnique({ where: { id: IDS.componente }, select: { codigo: true, nombre: true } });
  if (!component || component.codigo !== 'FIS-01' || component.nombre !== 'Física') fail('El componente objetivo no es FIS-01 Física.');

  const horario = await db.horario.findUnique({ where: { seccion_grado_anio_id: IDS.seccion }, select: { id: true, estado: true } });
  if (horario && horario.id !== IDS.horario) fail('5.º A ya tiene un horario preexistente; no se modifica.');
  const assignment = await db.asignacion_curso.findUnique({ where: { id: IDS.asignacion }, select: { horario_id: true, docente_id: true, componente_curricular_id: true } });
  if (assignment && (assignment.horario_id !== IDS.horario || assignment.docente_id !== IDS.docente || assignment.componente_curricular_id !== IDS.componente)) fail('El ID QA de asignación ya pertenece a otros datos.');

  for (const student of STUDENTS) {
    const [person, existingStudent, existingEnrollment] = await Promise.all([
      db.persona.findUnique({ where: { id: student.personaId }, select: { nombres: true, dni: true } }),
      db.estudiante.findUnique({ where: { id: student.estudianteId }, select: { persona_id: true, codigo_estudiante: true } }),
      db.matricula.findUnique({ where: { id: student.matriculaId }, select: { estudiante_id: true, anio_escolar_id: true, seccion_grado_anio_id: true, estado: true, monto_total: true } }),
    ]);
    if (person && (person.nombres !== student.nombres || person.dni !== student.dni)) fail(`El ID QA de persona ${student.personaId} ya está ocupado.`);
    if (existingStudent && (existingStudent.persona_id !== student.personaId || existingStudent.codigo_estudiante !== student.codigo)) fail(`El ID QA de estudiante ${student.estudianteId} ya está ocupado.`);
    if (existingEnrollment && (existingEnrollment.estudiante_id !== student.estudianteId || existingEnrollment.anio_escolar_id !== IDS.anio || existingEnrollment.seccion_grado_anio_id !== IDS.seccion || existingEnrollment.estado !== 'CONFIRMADA' || Number(existingEnrollment.monto_total) !== 0)) fail(`La matrícula QA ${student.matriculaId} no coincide con la fixture esperada.`);
    const [dniCollision, codeCollision] = await Promise.all([
      db.persona.findFirst({ where: { dni: student.dni, NOT: { id: student.personaId } }, select: { id: true } }),
      db.estudiante.findFirst({ where: { codigo_estudiante: student.codigo, NOT: { id: student.estudianteId } }, select: { id: true } }),
    ]);
    if (dniCollision || codeCollision) fail(`Existe una colisión con identificadores QA de ${student.codigo}.`);
  }

  const [qaObligations, qaAttendance, qaAcademicWrites] = await Promise.all([
    db.obligacion_pago.count({ where: { matricula_id: { in: IDS.matriculas } } }),
    db.registro_asistencia.count({ where: { matricula_id: { in: IDS.matriculas } } }),
    db.entregable.count({ where: { asignacion_curso_id: IDS.asignacion } }),
  ]);
  if (!allowFixtureDependencies && (qaObligations !== 0 || qaAttendance !== 0 || qaAcademicWrites !== 0)) fail('La fixture QA ya tiene dependencias; el seed no modifica datos de pruebas existentes.');

  return { year, section, periods, b2, evaluation, teacher, component, horario, assignment, students: STUDENTS, effects: { qaObligations, qaAttendance, qaAcademicWrites } };
}

async function apply(db, plan) {
  if (process.env.QA_SEED_ALLOW_WRITES !== '1') fail('Para escribir se requiere QA_SEED_ALLOW_WRITES=1 además de --apply.');
  await db.$transaction(async (tx) => {
    if (!plan.horario) await tx.horario.create({ data: { id: IDS.horario, seccion_grado_anio_id: IDS.seccion, estado: 'BORRADOR' } });
    if (!plan.assignment) await tx.asignacion_curso.create({ data: { id: IDS.asignacion, horario_id: IDS.horario, docente_id: IDS.docente, componente_curricular_id: IDS.componente } });
    for (const student of STUDENTS) {
      if (!(await tx.persona.findUnique({ where: { id: student.personaId }, select: { id: true } }))) await tx.persona.create({ data: { id: student.personaId, nombres: student.nombres, apellido_paterno: 'QA', apellido_materno: 'AC', dni: student.dni, fecha_nacimiento: new Date('2011-01-15'), genero: 'OTRO' } });
      if (!(await tx.estudiante.findUnique({ where: { id: student.estudianteId }, select: { id: true } }))) await tx.estudiante.create({ data: { id: student.estudianteId, persona_id: student.personaId, codigo_estudiante: student.codigo } });
      if (!(await tx.matricula.findUnique({ where: { id: student.matriculaId }, select: { id: true } }))) await tx.matricula.create({ data: { id: student.matriculaId, estudiante_id: student.estudianteId, anio_escolar_id: IDS.anio, seccion_grado_anio_id: IDS.seccion, porcentaje_descuento: 0, monto_total: 0, estado: 'CONFIRMADA', fecha_conformidad: new Date() } });
    }
  }, { isolationLevel: 'Serializable' });
}

async function cleanup(db, plan) {
  if (process.env.QA_SEED_ALLOW_WRITES !== '1') fail('Para limpiar se requiere QA_SEED_ALLOW_WRITES=1 además de --cleanup.');
  const [deliverables, evidences, periodNotes, annualNotes, attendance, obligations, exonerations, promotionResults] = await Promise.all([
    db.entregable.count({ where: { asignacion_curso_id: IDS.asignacion } }),
    db.evidencia.count({ where: { matricula_id: { in: IDS.matriculas } } }),
    db.nota_competencia_periodo.count({ where: { matricula_id: { in: IDS.matriculas } } }),
    db.nota_competencia_anual.count({ where: { matricula_id: { in: IDS.matriculas } } }),
    db.registro_asistencia.count({ where: { matricula_id: { in: IDS.matriculas } } }),
    db.obligacion_pago.count({ where: { matricula_id: { in: IDS.matriculas } } }),
    db.exoneracion.count({ where: { matricula_id: { in: IDS.matriculas } } }),
    db.resultado_promocion.count({ where: { matricula_id: { in: IDS.matriculas } } }),
  ]);
  const dependencies = { deliverables, evidences, periodNotes, annualNotes, attendance, obligations, exonerations, promotionResults };
  if (Object.values(dependencies).some((count) => count !== 0)) fail(`Limpieza detenida: existen dependencias QA o datos creados durante la prueba: ${JSON.stringify(dependencies)}`);
  await db.$transaction(async (tx) => {
    await tx.matricula.deleteMany({ where: { id: { in: IDS.matriculas } } });
    await tx.estudiante.deleteMany({ where: { id: { in: IDS.estudiantes } } });
    await tx.persona.deleteMany({ where: { id: { in: IDS.personas } } });
    await tx.asignacion_curso.deleteMany({ where: { id: IDS.asignacion } });
    await tx.horario.deleteMany({ where: { id: IDS.horario, seccion_grado_anio_id: IDS.seccion } });
  }, { isolationLevel: 'Serializable' });
  console.log(JSON.stringify({ mode: 'CLEANUP_COMPLETED', dependencies }, null, 2));
}

try {
  if (applying && cleaning) fail('Usa solo una operación: --apply o --cleanup.');
  const plan = await preflight(prisma, { allowFixtureDependencies: cleaning });
  if (cleaning) await cleanup(prisma, plan);
  else {
    console.log(JSON.stringify({ mode: applying ? 'APPLY_REQUESTED' : 'PLAN_ONLY', writes: applying ? 'requires QA_SEED_ALLOW_WRITES=1' : 'none', plan }, null, 2));
    if (applying) await apply(prisma, plan);
  }
} finally { await prisma.$disconnect(); }
