import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  TARGET_YEAR, TARGET_SECTIONS, TARGET_STUDENTS, TARGET_STUDENT_CODES, TARGET_STUDENT_SECTIONS,
  COURSES, EXONERATIONS, normalize,
} from './acad-2026-config.mjs';

const db = new PrismaClient();
const APPLY = process.argv.includes('--apply');
const CONFIRMED = process.argv.includes(`--confirm-year=${TARGET_YEAR}`);

function fail(message) { throw new Error(`[SEED ACADÉMICO ${TARGET_YEAR}] ${message}`); }
function guardWrites() {
  if (APPLY && (!CONFIRMED || process.env.QA_SEED_ALLOW_WRITES !== '1')) {
    fail('Para aplicar se requiere --apply, --confirm-year=2026 y QA_SEED_ALLOW_WRITES=1.');
  }
}
function one(rows, label) {
  if (rows.length !== 1) fail(`${label}: se esperaban 1 coincidencia y hay ${rows.length}.`);
  return rows[0];
}
function dateOnly(value) { return new Date(`${value}T00:00:00.000Z`); }
function areaForCourse(name) { return ['Cálculo', 'Estadística', 'Trigonometría'].includes(name) ? 'Matemática' : name === 'Educación Física' ? 'Educación Física' : 'Ciencia y Tecnología'; }
const PREFERRED_AREA_IDS = { 'Matemática': 'fd19cf55-d94e-4532-8ae8-1c8f827c953d', 'Educación Física': '03044a7c-af7e-49ea-9b26-f64e152c4217', 'Ciencia y Tecnología': 'c204b00c-15d5-4a52-ad7c-73b8a9dad1d7' };
function codeForCourse(name) { return { 'Cálculo': 'MAT-CALC-01', 'Estadística': 'MAT-EST-01', 'Trigonometría': 'MAT-TRI-01', 'Robótica': 'CYT-ROB-01' }[name] ?? `QA-${normalize(name).replaceAll(' ', '-').toUpperCase()}`; }

async function resolve(client) {
  const year = one(await client.anio_escolar.findMany({ where: { anio: TARGET_YEAR }, select: { id: true, fecha_inicio: true, fecha_fin: true, periodo_academico: { orderBy: { orden: 'asc' }, select: { id: true, estado: true } } } }), `año ${TARGET_YEAR}`);
  const missingAliases = Object.entries(TARGET_STUDENT_CODES).filter(([, code]) => !code).map(([alias]) => alias);
  if (missingAliases.length) fail(`Faltan códigos reales para: ${missingAliases.join(', ')}. Completar el manifiesto antes de aplicar.`);

  const courseTeacherEmails = Object.values(COURSES).flat().map(([, email]) => email);
  const emails = [...new Set([...Object.values(TARGET_STUDENTS), ...TARGET_SECTIONS.map((row) => row.tutor), ...courseTeacherEmails, process.env.ACADEMICO_2026_AUTORIZADOR_EMAIL ?? 'test.director@colegio.edu.pe'].filter(Boolean))];
  const users = await client.cuenta_usuario.findMany({ where: { correo_acceso: { in: emails } }, select: { id: true, correo_acceso: true, estado: true, persona: { select: { docente: { select: { id: true, activo: true } }, apoderado: { select: { id: true } } } }, cuenta_rol: { select: { rol: { select: { nombre: true } } } } } });
  const byEmail = new Map(users.map((row) => [row.correo_acceso, row]));
  for (const email of emails) if (!byEmail.has(email)) fail(`Cuenta no encontrada: ${email}.`);
  for (const target of TARGET_SECTIONS) if (!byEmail.get(target.tutor)?.persona.docente?.activo) fail(`Docente/tutor no activo: ${target.tutor}.`);
  const authorizer = byEmail.get(process.env.ACADEMICO_2026_AUTORIZADOR_EMAIL ?? 'test.director@colegio.edu.pe');
  if (!authorizer || !authorizer.cuenta_rol.some(({ rol }) => ['Director', 'Administrador'].includes(rol.nombre))) fail('La cuenta autorizadora debe ser Director o Administrador.');

  const students = await client.estudiante.findMany({ where: { codigo_estudiante: { in: Object.values(TARGET_STUDENT_CODES) } }, select: { id: true, codigo_estudiante: true, matricula: { where: { anio_escolar_id: year.id }, select: { id: true, seccion_grado_anio_id: true } }, estudiante_apoderado: { select: { apoderado: { select: { persona: { select: { correo: true } } } } } } } });
  if (new Set(students.map((row) => row.codigo_estudiante)).size !== students.length) fail('Hay códigos de estudiante duplicados.');
  const byCode = new Map(students.map((row) => [row.codigo_estudiante, row]));
  const grades = await client.grado.findMany({ where: { fecha_eliminacion: null }, select: { id: true, nombre: true } });
  const components = await client.componente_curricular.findMany({ where: { fecha_eliminacion: null }, select: { id: true, nombre: true, area_curricular_id: true, componente_grado: { select: { grado_id: true } } } });
  const areas = await client.area_curricular.findMany({ select: { id: true, nombre: true } });
  const sections = [];
  for (const target of TARGET_SECTIONS) {
    const grade = one(grades.filter((row) => normalize(row.nombre).startsWith(normalize(target.grado))), `grado ${target.grado}`);
    const componentRows = COURSES[target.key].map(([name, email]) => {
      const matches = components.filter((row) => normalize(row.nombre) === normalize(name) && row.componente_grado.some((link) => link.grado_id === grade.id));
      if (matches.length > 1) fail(`curso ${name} para ${target.key}: hay ${matches.length} coincidencias.`);
      const area = one(areas.filter((row) => row.id === PREFERRED_AREA_IDS[areaForCourse(name)]), `área de ${name}`);
      return { name, email, area, component: matches[0] ?? { id: null, nombre: name, area_curricular_id: area.id, componente_grado: [] }, missingFromCatalog: matches.length === 0 };
    });
    sections.push({ target, grade, componentRows });
  }
  return { year, users: byEmail, students: byCode, sections, authorizer };
}

async function apply(resolved) {
  const { year, users, students, sections, authorizer } = resolved;
  await db.$transaction(async (tx) => {
    const sectionIds = new Map();
    for (const [alias, code] of Object.entries(TARGET_STUDENT_CODES)) {
      if (students.has(code)) continue;
      const guardian = users.get(TARGET_STUDENTS[alias]);
      const apoderadoId = guardian?.persona.apoderado?.[0]?.id;
      if (!apoderadoId) fail(`No se encontró apoderado para ${TARGET_STUDENTS[alias]}.`);
      const persona = await tx.persona.create({ data: { nombres: alias, apellido_paterno: 'QA', apellido_materno: '2026', dni: code, fecha_nacimiento: new Date('2012-01-01T00:00:00.000Z') } });
      const student = await tx.estudiante.create({ data: { persona_id: persona.id, codigo_estudiante: code } });
      await tx.estudiante_apoderado.create({ data: { estudiante_id: student.id, apoderado_id: apoderadoId, parentesco: 'PADRE', es_principal: true } });
      students.set(code, { id: student.id, codigo_estudiante: code, matricula: [], estudiante_apoderado: [{ apoderado: { persona: { correo: TARGET_STUDENTS[alias] } } }] });
    }
    for (const item of sections) {
      const tutorId = users.get(item.target.tutor).persona.docente.id;
      let section = await tx.seccion_grado_anio.findFirst({ where: { anio_escolar_id: year.id, grado_id: item.grade.id, nombre: item.target.nombre }, select: { id: true, horario: { select: { id: true, estado: true } } } });
      if (!section) section = await tx.seccion_grado_anio.create({ data: { anio_escolar_id: year.id, grado_id: item.grade.id, nombre: item.target.nombre, aforo: 40, tutor_docente_id: tutorId }, select: { id: true, horario: { select: { id: true, estado: true } } } });
      else {
        if (section.horario && section.horario.estado !== 'BORRADOR') fail(`El horario de ${item.target.key} no está en BORRADOR.`);
        await tx.seccion_grado_anio.update({ where: { id: section.id }, data: { tutor_docente_id: tutorId } });
      }
      const horario = section.horario ?? await tx.horario.create({ data: { seccion_grado_anio_id: section.id, estado: 'BORRADOR' }, select: { id: true, estado: true } });
      sectionIds.set(item.target.key, { id: section.id, horarioId: horario.id });

      for (const [alias, email] of Object.entries(TARGET_STUDENTS).filter(([key]) => TARGET_STUDENT_SECTIONS[key] === item.target.key)) {
        const student = students.get(TARGET_STUDENT_CODES[alias]);
        if (!student) fail(`No se resolvió ${alias}.`);
        const existing = student.matricula[0];
        if (existing && existing.seccion_grado_anio_id !== section.id) fail(`${alias} ya tiene matrícula 2026 en otra sección.`);
        await tx.matricula.upsert({ where: { estudiante_id_anio_escolar_id: { estudiante_id: student.id, anio_escolar_id: year.id } }, update: { seccion_grado_anio_id: section.id, estado: 'CONFIRMADA' }, create: { estudiante_id: student.id, anio_escolar_id: year.id, seccion_grado_anio_id: section.id, porcentaje_descuento: 0, monto_total: 0, estado: 'CONFIRMADA', fecha_conformidad: new Date() } });
        if (!student.estudiante_apoderado.some(({ apoderado }) => apoderado.persona.correo === email)) fail(`${alias} no está vinculado al apoderado ${email}.`);
      }
      for (const row of item.componentRows) {
        if (!row.component.id) {
          const reusable = await tx.componente_curricular.findFirst({ where: { nombre: row.name, area_curricular_id: row.area.id, fecha_eliminacion: null, componente_grado: { some: { grado_id: item.grade.id } } }, select: { id: true, area_curricular_id: true } });
          if (reusable) row.component = reusable;
        }
        if (!row.component.id) {
          const competencias = await tx.competencia.findMany({ where: { area_curricular_id: row.area.id, componente_grado_competencia: { some: { grado_id: item.grade.id } } }, select: { id: true } });
          if (!competencias.length) fail(`No hay competencias configuradas para ${row.name} en ${item.grade.nombre}.`);
          const created = await tx.componente_curricular.create({ data: { nombre: row.name, codigo: codeForCourse(row.name), area_curricular_id: row.area.id, horas_semanas: 2, anio_inicio: TARGET_YEAR, componente_grado: { create: { grado_id: item.grade.id } } }, select: { id: true, area_curricular_id: true } });
          for (const competencia of competencias) await tx.componente_grado_competencia.create({ data: { componente_curricular_id: created.id, grado_id: item.grade.id, competencia_id: competencia.id, ciclo_aplicable: 'VI' } });
          row.component = created;
        }
        const docenteId = users.get(row.email).persona.docente.id;
        await tx.docente_componente.upsert({ where: { docente_id_componente_curricular_id: { docente_id: docenteId, componente_curricular_id: row.component.id } }, update: {}, create: { docente_id: docenteId, componente_curricular_id: row.component.id } });
        const existing = await tx.asignacion_curso.findFirst({ where: { horario_id: horario.id, componente_curricular_id: row.component.id }, select: { id: true } });
        const assignment = existing ? await tx.asignacion_curso.update({ where: { id: existing.id }, data: { docente_id: docenteId } }) : await tx.asignacion_curso.create({ data: { horario_id: horario.id, docente_id: docenteId, componente_curricular_id: row.component.id } });
        for (const period of year.periodo_academico) await tx.estado_asignacion_periodo.upsert({ where: { asignacion_curso_id_periodo_academico_id: { asignacion_curso_id: assignment.id, periodo_academico_id: period.id } }, update: {}, create: { asignacion_curso_id: assignment.id, periodo_academico_id: period.id, estado: 'EN_PROCESO' } });
      }
    }
    for (const item of EXONERATIONS) {
      const student = students.get(TARGET_STUDENT_CODES[item.student]);
      const sectionKey = item.student === 'hijo2Balvare' ? '5B' : '4A';
      const section = sectionIds.get(sectionKey);
      const matricula = await tx.matricula.findUnique({ where: { estudiante_id_anio_escolar_id: { estudiante_id: student.id, anio_escolar_id: year.id } } });
      const component = sections.find((row) => row.target.key === sectionKey).componentRows.find((row) => normalize(row.name) === normalize(item.course)).component;
      const existing = await tx.exoneracion.findFirst({ where: { matricula_id: matricula.id, clave_alcance: component.area_curricular_id, fecha_inicio: year.fecha_inicio } });
      const data = { matricula_id: matricula.id, area_curricular_id: component.area_curricular_id, alcance: 'AREA', clave_alcance: component.area_curricular_id, estado: 'AUTORIZADA', fecha_inicio: year.fecha_inicio, fecha_fin: year.fecha_fin, motivo: 'Exoneración anual de Educación Física', solicitada_por_id: users.get(TARGET_STUDENTS[item.student]).id, autorizada_por_id: authorizer.id, fecha_autorizacion: new Date() };
      if (existing) await tx.exoneracion.update({ where: { id: existing.id }, data }); else await tx.exoneracion.create({ data });
    }
  }, { timeout: 120000 });
}

try {
  guardWrites();
  const resolved = await resolve(db);
  const requestedAssignments = Object.values(COURSES).reduce((sum, rows) => sum + rows.length, 0);
  const catalogCreates = [...new Set(resolved.sections.flatMap((section) => section.componentRows.filter((row) => row.missingFromCatalog).map((row) => row.name)))];
  console.log(JSON.stringify({ mode: APPLY ? 'APPLY' : 'PLAN_ONLY', year: TARGET_YEAR, sections: TARGET_SECTIONS.map((row) => row.key), requestedAssignments, catalogCreates, exonerations: EXONERATIONS.length, createsAcademicNotes: 0, createsDeliverables: 0, studentCodesReady: true }, null, 2));
  if (APPLY) await apply(resolved);
} finally { await db.$disconnect(); }
