import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
try {
  const assignment = await db.asignacion_curso.findUnique({ where: { id: '3c60f004-6bd2-403f-b276-41c0f11c8374' }, include: { horario: true, entregable: { where: { periodo_academico_id: '88f75909-5dfb-49dd-a5ba-344b97f89a72', fecha_eliminacion: null }, include: { competencia: true, evidencia: true } } } });
  const students = await db.matricula.findMany({ where: { seccion_grado_anio_id: assignment.horario.seccion_grado_anio_id }, select: { id: true, estudiante: { select: { codigo_estudiante: true } } } });
  const competencies = assignment.entregable.map(e => e.competencia_id).filter(Boolean);
  const official = await db.nota_competencia_periodo.findMany({ where: { matricula_id: { in: students.map(m => m.id) }, competencia_id: { in: competencies }, periodo_academico_id: '88f75909-5dfb-49dd-a5ba-344b97f89a72' }, include: { nivel_logro: true } });
  console.log(JSON.stringify({ students, contents: assignment.entregable.map(e => ({ titulo: e.titulo, competencia: e.competencia?.nombre, evidencia: e.evidencia.map(v => ({ matricula: v.matricula_id, nota: v.nota_original, estado: v.estado })) })), official }, null, 2));
} finally { await db.$disconnect(); }
