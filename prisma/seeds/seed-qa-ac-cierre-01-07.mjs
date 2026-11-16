import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';

/**
 * Fixture QA para CP-AC-CIERRE-01..07.
 * Reutiliza las matrículas, entregables y calificaciones QA existentes de 5.º A.
 * Solo agrega un tutor QA para la sección y un apoderado QA para el primer alumno.
 *
 * Seguridad:
 * - Sin --apply: auditoría y plan, sin escrituras.
 * - Las escrituras requieren QA_SEED_ALLOW_WRITES=1 y --apply.
 * - --cleanup elimina únicamente los IDs fijos de esta fixture y restaura el tutor nulo.
 */

const IDS = {
  anio: '32b035fd-f6f4-4310-a2aa-2b9cf61b00a2',
  seccion: '3494713c-8140-494e-a247-06cc07b1a67d',
  matricula: '5c6b8f55-41ee-4bcb-8ab2-6d95f4efc031',
  tutorPersona: '8c6b8f55-41ee-4bcb-8ab2-6d95f4efc071',
  tutorDocente: '8c6b8f55-41ee-4bcb-8ab2-6d95f4efc072',
  tutorCuenta: '8c6b8f55-41ee-4bcb-8ab2-6d95f4efc073',
  apoderadoPersona: '8c6b8f55-41ee-4bcb-8ab2-6d95f4efc081',
  apoderado: '8c6b8f55-41ee-4bcb-8ab2-6d95f4efc082',
  apoderadoCuenta: '8c6b8f55-41ee-4bcb-8ab2-6d95f4efc083',
};

const prisma = new PrismaClient();
const applying = process.argv.includes('--apply');
const cleaning = process.argv.includes('--cleanup');
const allowWrites = process.env.QA_SEED_ALLOW_WRITES === '1';

function fail(message) {
  throw new Error(`[QA AC-CIERRE abortado] ${message}`);
}

async function getContext(db) {
  const [year, section, enrollment, tutorRole, teacherRole, parentRole, existingTutor, existingParent] =
    await Promise.all([
      db.anio_escolar.findUnique({ where: { id: IDS.anio }, select: { id: true, anio: true, activo: true } }),
      db.seccion_grado_anio.findUnique({ where: { id: IDS.seccion }, select: { id: true, anio_escolar_id: true, tutor_docente_id: true, nombre: true } }),
      db.matricula.findUnique({ where: { id: IDS.matricula }, select: { id: true, anio_escolar_id: true, seccion_grado_anio_id: true, estado: true, estudiante_id: true } }),
      db.rol.findUnique({ where: { nombre: 'Tutor' }, select: { id: true, nombre: true } }),
      db.rol.findUnique({ where: { nombre: 'Docente' }, select: { id: true, nombre: true } }),
      db.rol.findUnique({ where: { nombre: 'Apoderado' }, select: { id: true, nombre: true } }),
      db.docente.findUnique({ where: { id: IDS.tutorDocente }, select: { id: true, persona_id: true, codigo_docente: true } }),
      db.apoderado.findUnique({ where: { id: IDS.apoderado }, select: { id: true, persona_id: true } }),
    ]);

  if (!year || year.anio !== 2026 || !year.activo) fail('El año QA no es 2026 activo.');
  if (!section || section.anio_escolar_id !== IDS.anio || section.nombre !== 'A') fail('La sección QA no es 5.º A de 2026.');
  if (!enrollment || enrollment.anio_escolar_id !== IDS.anio || enrollment.seccion_grado_anio_id !== IDS.seccion || enrollment.estado !== 'CONFIRMADA') {
    fail('La matrícula QA objetivo no es confirmada en 5.º A.');
  }
  if (!tutorRole || !teacherRole || !parentRole) fail('Faltan roles Tutor, Docente o Apoderado en el catálogo.');
  if (section.tutor_docente_id && section.tutor_docente_id !== IDS.tutorDocente) fail('5.º A ya tiene un tutor preexistente; no se sobrescribe.');

  return { year, section, enrollment, tutorRole, teacherRole, parentRole, existingTutor, existingParent };
}

async function verifyFixedRecords(db, estudianteId) {
  const [tutorPersona, tutorAccount, parentPersona, parentAccount, link] = await Promise.all([
    db.persona.findUnique({ where: { id: IDS.tutorPersona }, select: { id: true, dni: true } }),
    db.cuenta_usuario.findUnique({ where: { id: IDS.tutorCuenta }, select: { id: true, persona_id: true, correo_acceso: true } }),
    db.persona.findUnique({ where: { id: IDS.apoderadoPersona }, select: { id: true, dni: true } }),
    db.cuenta_usuario.findUnique({ where: { id: IDS.apoderadoCuenta }, select: { id: true, persona_id: true, correo_acceso: true } }),
    db.estudiante_apoderado.findUnique({ where: { estudiante_id_apoderado_id: { estudiante_id: estudianteId, apoderado_id: IDS.apoderado } }, select: { estudiante_id: true, apoderado_id: true } }),
  ]);
  if (tutorPersona && tutorPersona.dni !== 'QA_CIERRE_T01') fail('El ID de persona tutor QA está ocupado.');
  if (tutorAccount && (tutorAccount.persona_id !== IDS.tutorPersona || tutorAccount.correo_acceso !== 'qa.ac.cierre.tutor@colegio.edu.pe')) fail('La cuenta tutor QA está ocupada.');
  if (parentPersona && parentPersona.dni !== 'QA_CIERRE_A01') fail('El ID de persona apoderado QA está ocupado.');
  if (parentAccount && (parentAccount.persona_id !== IDS.apoderadoPersona || parentAccount.correo_acceso !== 'qa.ac.cierre.apoderado@colegio.edu.pe')) fail('La cuenta apoderado QA está ocupada.');
  if (link && (link.estudiante_id !== IDS.matricula || link.apoderado_id !== IDS.apoderado)) fail('El vínculo QA está ocupado.');
  return { tutorPersona, tutorAccount, parentPersona, parentAccount, link };
}

async function plan(db) {
  const context = await getContext(db);
  const fixed = await verifyFixedRecords(db, context.enrollment.estudiante_id);
  return {
    reuse: {
      anio: context.year,
      seccion: context.section,
      matricula: context.enrollment,
      tutorActual: context.section.tutor_docente_id,
      evidencias: await db.evidencia.count({ where: { matricula_id: IDS.matricula } }),
    },
    create: {
      tutorPersona: !fixed.tutorPersona,
      tutorDocente: !context.existingTutor,
      tutorCuenta: !fixed.tutorAccount,
      apoderadoPersona: !fixed.parentPersona,
      apoderado: !context.existingParent,
      apoderadoCuenta: !fixed.parentAccount,
      vinculoEstudianteApoderado: !fixed.link,
    },
    update: { seccionTutorDocenteId: context.section.tutor_docente_id === null ? IDS.tutorDocente : null },
    protected: ['periodos académicos', 'asignaciones', 'entregables', 'evidencias', 'notas', 'finanzas', 'asistencia'],
  };
}

async function apply(db) {
  if (!allowWrites) fail('Use QA_SEED_ALLOW_WRITES=1 para habilitar escrituras.');
  const context = await getContext(db);
  const fixed = await verifyFixedRecords(db, context.enrollment.estudiante_id);
  const hash = await bcrypt.hash('QA_AC_CIERRE_2026!', 10);

  await db.$transaction(async (tx) => {
    if (!fixed.tutorPersona) await tx.persona.create({ data: { id: IDS.tutorPersona, nombres: 'QA_AC_CIERRE_TUTOR_01', apellido_paterno: 'QA', apellido_materno: 'Cierre', dni: 'QA_CIERRE_T01', fecha_nacimiento: new Date('1990-01-01'), correo: 'qa.ac.cierre.tutor@colegio.edu.pe' } });
    if (!context.existingTutor) await tx.docente.create({ data: { id: IDS.tutorDocente, persona_id: IDS.tutorPersona, codigo_docente: 'QA_AC_CIERRE_TUTOR_01', fecha_ingreso: new Date('2026-01-01'), activo: true } });
    if (!fixed.tutorAccount) await tx.cuenta_usuario.create({ data: { id: IDS.tutorCuenta, persona_id: IDS.tutorPersona, correo_acceso: 'qa.ac.cierre.tutor@colegio.edu.pe', contrasena_hash: hash, estado: 'ACTIVA', correo_confirmado: true } });
    if (!fixed.tutorAccount) {
      await tx.cuenta_rol.createMany({ data: [{ cuenta_usuario_id: IDS.tutorCuenta, rol_id: context.tutorRole.id }, { cuenta_usuario_id: IDS.tutorCuenta, rol_id: context.teacherRole.id }], skipDuplicates: true });
    }
    if (context.section.tutor_docente_id === null) await tx.seccion_grado_anio.update({ where: { id: IDS.seccion }, data: { tutor_docente_id: IDS.tutorDocente } });
    if (!fixed.parentPersona) await tx.persona.create({ data: { id: IDS.apoderadoPersona, nombres: 'QA_AC_CIERRE_APODERADO_01', apellido_paterno: 'QA', apellido_materno: 'Cierre', dni: 'QA_CIERRE_A01', fecha_nacimiento: new Date('1985-01-01'), correo: 'qa.ac.cierre.apoderado@colegio.edu.pe' } });
    if (!context.existingParent) await tx.apoderado.create({ data: { id: IDS.apoderado, persona_id: IDS.apoderadoPersona } });
    if (!fixed.parentAccount) await tx.cuenta_usuario.create({ data: { id: IDS.apoderadoCuenta, persona_id: IDS.apoderadoPersona, correo_acceso: 'qa.ac.cierre.apoderado@colegio.edu.pe', contrasena_hash: hash, estado: 'ACTIVA', correo_confirmado: true } });
    if (!fixed.parentAccount) await tx.cuenta_rol.create({ data: { cuenta_usuario_id: IDS.apoderadoCuenta, rol_id: context.parentRole.id } });
    if (!fixed.link) await tx.estudiante_apoderado.create({ data: { estudiante_id: context.enrollment.estudiante_id, apoderado_id: IDS.apoderado, parentesco: 'TUTOR_LEGAL', es_principal: true } });
  });
  console.log(JSON.stringify({ applied: true, tutorEmail: 'qa.ac.cierre.tutor@colegio.edu.pe', apoderadoEmail: 'qa.ac.cierre.apoderado@colegio.edu.pe', password: 'QA_AC_CIERRE_2026!' }, null, 2));
}

async function cleanup(db) {
  if (!allowWrites) fail('Use QA_SEED_ALLOW_WRITES=1 para habilitar limpieza.');
  const context = await getContext(db);
  const fixed = await verifyFixedRecords(db, context.enrollment.estudiante_id);
  await db.$transaction(async (tx) => {
    if (context.section.tutor_docente_id === IDS.tutorDocente) await tx.seccion_grado_anio.update({ where: { id: IDS.seccion }, data: { tutor_docente_id: null } });
    if (fixed.link) await tx.estudiante_apoderado.delete({ where: { estudiante_id_apoderado_id: { estudiante_id: context.enrollment.estudiante_id, apoderado_id: IDS.apoderado } } });
    await tx.cuenta_rol.deleteMany({ where: { cuenta_usuario_id: { in: [IDS.tutorCuenta, IDS.apoderadoCuenta] } } });
    await tx.cuenta_usuario.deleteMany({ where: { id: { in: [IDS.tutorCuenta, IDS.apoderadoCuenta] } } });
    await tx.apoderado.deleteMany({ where: { id: IDS.apoderado } });
    await tx.docente.deleteMany({ where: { id: IDS.tutorDocente } });
    await tx.persona.deleteMany({ where: { id: { in: [IDS.tutorPersona, IDS.apoderadoPersona] } } });
  });
  console.log(JSON.stringify({ cleaned: true }, null, 2));
}

try {
  if (cleaning) await cleanup(prisma);
  else if (applying) await apply(prisma);
  else console.log(JSON.stringify(await plan(prisma), null, 2));
} finally {
  await prisma.$disconnect();
}
