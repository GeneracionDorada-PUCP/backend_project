import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  TARGET_YEAR,
  TARGET_SECTIONS,
  TARGET_STUDENTS,
  COURSES,
  EXONERATIONS,
  normalize,
  fullName,
} from './acad-2026-config.mjs';

const db = new PrismaClient();

function fail(message) {
  throw new Error(`[AUDITORÍA ACADÉMICO ${TARGET_YEAR}] ${message}`);
}

function oneByNormalized(rows, value, label, formatter = (row) => row.nombre) {
  const wanted = normalize(value);
  const matches = rows.filter((row) => normalize(formatter(row)) === wanted);
  if (matches.length !== 1) {
    fail(`${label} '${value}' tiene ${matches.length} coincidencias; se requiere exactamente una.`);
  }
  return matches[0];
}

async function audit() {
  const years = await db.anio_escolar.findMany({
    where: { anio: TARGET_YEAR },
    select: {
      id: true, anio: true, activo: true, num_periodos: true,
      institucion_id: true, fecha_inicio: true, fecha_fin: true,
      periodo_academico: { orderBy: { orden: 'asc' }, select: { id: true, orden: true, estado: true, fecha_inicio: true, fecha_fin: true } },
      seccion_grado_anio: { select: { id: true, nombre: true, grado_id: true, tutor_docente_id: true, horario: { select: { id: true, estado: true } }, grado: { select: { nombre: true } } } },
    },
  });
  if (years.length !== 1) fail(`Se esperaban 1 año 2026 y se encontraron ${years.length}.`);
  const year = years[0];

  const emails = [...new Set([
    ...TARGET_SECTIONS.map((section) => section.tutor),
    ...Object.values(TARGET_STUDENTS),
  ])];
  const users = await db.cuenta_usuario.findMany({
    where: { correo_acceso: { in: emails } },
    select: {
      id: true, correo_acceso: true, estado: true,
      persona: {
        select: {
          id: true, nombres: true, apellido_paterno: true, apellido_materno: true,
          docente: { select: { id: true, activo: true, codigo_docente: true } },
          apoderado: { select: { id: true, fecha_eliminacion: true } },
        },
      },
      cuenta_rol: { select: { rol: { select: { nombre: true } } } },
    },
  });

  const students = await db.estudiante.findMany({
    where: { fecha_eliminacion: null },
    select: {
      id: true, codigo_estudiante: true,
      persona: { select: { nombres: true, apellido_paterno: true, apellido_materno: true } },
      matricula: { where: { anio_escolar_id: year.id }, select: { id: true, estado: true, seccion_grado_anio_id: true, seccion_grado_anio: { select: { nombre: true, grado: { select: { nombre: true } } } } } },
      estudiante_apoderado: { select: { es_principal: true, parentesco: true, apoderado: { select: { persona: { select: { correo: true } } } } } },
    },
  });

  const components = await db.componente_curricular.findMany({
    where: { fecha_eliminacion: null },
    select: { id: true, nombre: true, codigo: true, area_curricular_id: true, componente_grado: { select: { grado_id: true, grado: { select: { nombre: true } }, componente_grado_competencia: { select: { competencia: { select: { id: true, nombre: true, ciclo: true, area_curricular_id: true } } } } } } },
  });
  const areas = await db.area_curricular.findMany({ select: { id: true, nombre: true } });
  const areaById = new Map(areas.map((area) => [area.id, area]));

  const targetSections = TARGET_SECTIONS.map((target) => {
    const section = year.seccion_grado_anio.find((row) => normalize(row.nombre) === normalize(target.nombre) && normalize(row.grado.nombre).startsWith(normalize(target.grado)));
    return { ...target, found: section ?? null };
  });
  const targetSectionIds = targetSections.flatMap((row) => row.found ? [row.found.id] : []);
  const assignments = await db.asignacion_curso.findMany({
    where: { horario: { seccion_grado_anio_id: { in: targetSectionIds } } },
    select: { id: true, docente_id: true, componente_curricular_id: true, horario_id: true, docente_componente: { select: { docente: { select: { persona: { select: { nombres: true, apellido_paterno: true } } } }, componente_curricular: { select: { id: true, nombre: true, codigo: true, area_curricular: { select: { nombre: true } } } } } }, horario: { select: { seccion_grado_anio_id: true } } },
  });
  const assignmentIds = assignments.map((row) => row.id);
  const sectionIds = targetSectionIds;
  const studentIds = students.flatMap((student) => student.matricula.map((row) => student.id));
  const yearPeriodIds = year.periodo_academico.map((period) => period.id);
  const counts = {
    targetSections: await db.seccion_grado_anio.count({ where: { id: { in: sectionIds } } }),
    targetEnrollments: await db.matricula.count({ where: { anio_escolar_id: year.id, seccion_grado_anio_id: { in: sectionIds } } }),
    targetAssignments: assignments.length,
    targetBlocks: await db.bloque_horario.count({ where: { asignacion_curso: { horario: { seccion_grado_anio_id: { in: sectionIds } } } } }),
    targetDeliverables: await db.entregable.count({ where: { asignacion_curso_id: { in: assignmentIds } } }),
    targetEvidence: await db.evidencia.count({ where: { matricula: { anio_escolar_id: year.id, seccion_grado_anio_id: { in: sectionIds } } } }),
    targetPeriodNotes: await db.nota_competencia_periodo.count({ where: { periodo_academico_id: { in: yearPeriodIds }, matricula: { seccion_grado_anio_id: { in: sectionIds } } } }),
    targetAnnualNotes: await db.nota_competencia_anual.count({ where: { matricula: { seccion_grado_anio_id: { in: sectionIds } } } }),
    targetClosureStates: await db.estado_asignacion_periodo.count({ where: { asignacion_curso_id: { in: assignmentIds } } }),
    targetExonerations: await db.exoneracion.count({ where: { matricula: { seccion_grado_anio_id: { in: sectionIds } } } }),
  };
  const catalogMatches = {};
  for (const [sectionKey, courses] of Object.entries(COURSES)) {
    catalogMatches[sectionKey] = courses.map(([course, email]) => {
      const rows = components.filter((component) => normalize(component.nombre) === normalize(course));
      return {
        course, email,
        matches: rows.map((component) => ({ id: component.id, nombre: component.nombre, codigo: component.codigo, area: areaById.get(component.area_curricular_id)?.nombre ?? null, grados: component.componente_grado.map((grade) => ({ gradoId: grade.grado_id, grado: grade.grado.nombre, competencias: grade.componente_grado_competencia.map((link) => link.competencia) })) })),
      };
    });
  }

  const competencies = {};
  for (const component of components) {
    const area = areaById.get(component.area_curricular_id);
    const areaKey = normalize(area?.nombre);
    if (!areaKey.includes('matematic') && !areaKey.includes('ciencia') && !areaKey.includes('educacion fisica')) continue;
    for (const grade of component.componente_grado) {
      const gradeKey = normalize(grade.grado.nombre).startsWith('4') ? '4' : normalize(grade.grado.nombre).startsWith('5') ? '5' : null;
      if (!gradeKey) continue;
      const key = `${areaKey}:${gradeKey}`;
      const bucket = competencies[key] ?? { areaId: component.area_curricular_id, area: area.nombre, grado: grade.grado.nombre, competencias: new Map() };
      for (const link of grade.componente_grado_competencia) bucket.competencias.set(link.competencia.id, link.competencia);
      competencies[key] = bucket;
    }
  }
  const competencyCatalog = Object.fromEntries(Object.entries(competencies).map(([key, value]) => [key, { ...value, competencias: [...value.competencias.values()] }]));

  const exonerationCandidates = EXONERATIONS.map((item) => ({
    ...item,
    studentMatches: students.filter((student) => normalize(fullName(student.persona)).includes(normalize(item.student)) || normalize(student.codigo_estudiante).includes(normalize(item.student))),
    courseMatches: components.filter((component) => normalize(component.nombre) === normalize(item.course)).map((component) => ({ id: component.id, nombre: component.nombre, area: areaById.get(component.area_curricular_id)?.nombre ?? null })),
  }));

  const requestedGuardians = [...new Set(Object.values(TARGET_STUDENTS))];
  const studentRoster = requestedGuardians.map((email) => ({
    guardian: email,
    students: students
      .filter((student) => student.estudiante_apoderado.some((link) => link.apoderado.persona.correo === email))
      .map((student) => ({
        id: student.id,
        code: student.codigo_estudiante,
        name: fullName(student.persona),
        enrollments: student.matricula,
      })),
  }));

  const compact = {
    year: { id: year.id, anio: year.anio, activo: year.activo, num_periodos: year.num_periodos, periodos: year.periodo_academico },
    users: users.map((user) => ({ email: user.correo_acceso, id: user.id, estado: user.estado, roles: user.cuenta_rol.map((row) => row.rol.nombre), docente: user.persona.docente, apoderado: user.persona.apoderado })),
    sections: targetSections,
    roster: studentRoster,
    assignments: assignments.map((row) => ({ id: row.id, sectionId: row.horario.seccion_grado_anio_id, docenteId: row.docente_id, docente: fullName(row.docente_componente.docente.persona), componenteId: row.componente_curricular_id, componente: row.docente_componente.componente_curricular.nombre, codigo: row.docente_componente.componente_curricular.codigo })),
    catalog: catalogMatches,
    competencies: competencyCatalog,
    exonerations: exonerationCandidates,
    counts,
  };

  return {
    mode: 'READ_ONLY_AUDIT',
    targetYear: year,
    users,
    students,
    targetSections,
    assignments,
    catalogMatches,
    exonerationCandidates,
    counts,
    preservedByPolicy: ['cuenta_usuario', 'persona', 'docente', 'apoderado', 'estudiante', 'estudiante_apoderado', 'rol', 'area_curricular', 'competencia', 'componente_curricular', 'componente_grado', 'componente_grado_competencia', 'otros años escolares', 'logs de auditoría'],
    cleanupScope: { yearId: year.id, sectionIds, assignmentIds, periodIds: yearPeriodIds },
    compact,
  };
}

try {
  const result = await audit();
  console.log(JSON.stringify(process.argv.includes('--compact') ? result.compact : result, null, 2));
} finally {
  await db.$disconnect();
}
