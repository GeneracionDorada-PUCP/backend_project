import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { CompetenciasExigiblesService } from '../../dist/modules/estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import { ConsolidacionNotasService } from '../../dist/modules/academico/consolidacion-notas/aplicacion/consolidacion-notas.service.js';
import { ExoneracionesService } from '../../dist/modules/academico/exoneraciones/aplicacion/exoneraciones.service.js';
import { CoberturaEntregablesService } from '../../dist/modules/academico/entregables/aplicacion/cobertura-entregables.service.js';
import { ConsolidacionAnualService } from '../../dist/modules/academico/consolidacion-anual/aplicacion/consolidacion-anual.service.js';
import { CierreGeneralService } from '../../dist/modules/academico/cierre-general/aplicacion/cierre-general.service.js';
import { FinalizacionAsignacionPeriodoService } from '../../dist/modules/academico/finalizacion-asignacion-periodo/aplicacion/finalizacion-asignacion-periodo.service.js';

const db = new PrismaClient();
try {
  const years = await db.anio_escolar.findMany({ where: { anio: 2026 }, include: { periodo_academico: true } });
  if (years.length !== 1) throw new Error('Se requiere un único año 2026');
  const period = years[0].periodo_academico.find(p => p.orden === 1);
  if (!period) throw new Error('No existe B1');
  const director = await db.cuenta_usuario.findUnique({ where: { correo_acceso: 'test.director@colegio.edu.pe' } });
  if (!director) throw new Error('No existe la cuenta de director acordada');
  const exigibles = new CompetenciasExigiblesService(db);
  const notas = new ConsolidacionNotasService(db, exigibles, new ExoneracionesService(db));
  const cierre = new CierreGeneralService(db, exigibles, notas, new CoberturaEntregablesService(db, exigibles), new ConsolidacionAnualService(db));
  if (process.argv.includes('--repair')) {
    const biologyId = '3cb2443b-80dc-4894-aaf5-aa5d14e78667';
    const extraId = '5d443a8a-1ec8-45b7-b40c-de6302d89c34';
    const tutor = await db.cuenta_usuario.findUnique({ where: { correo_acceso: 'test.tutor@colegio.edu.pe' } });
    const teacher = await db.docente.findFirst({ where: { persona_id: tutor.persona_id } });
    if (!teacher) throw new Error('No se encontró el docente Test Tutor');
    const selection = { horario: { include: { seccion_grado_anio: true } }, docente_componente: { include: { componente_curricular: true } }, _count: { select: { entregable: true, bloque_horario: true, estado_asignacion_periodo: true } } };
    const biology = await db.asignacion_curso.findUnique({ where: { id: biologyId }, include: selection });
    const extra = await db.asignacion_curso.findUnique({ where: { id: extraId }, include: selection });
    console.log('REPARACION_PREVIA', JSON.stringify({ biology, extra }));
    if (biology.horario.seccion_grado_anio.anio_escolar_id !== years[0].id || biology.docente_componente.componente_curricular.nombre !== 'Biología') throw new Error('La asignación de Biología no coincide');
    if (extra && (extra.horario.seccion_grado_anio.anio_escolar_id !== years[0].id || extra.docente_componente.componente_curricular.nombre !== 'Algoritmos Avanzados' || extra._count.entregable || extra._count.estado_asignacion_periodo)) throw new Error('Algoritmos contiene datos académicos o no coincide: no se eliminará');
    await db.$transaction(async tx => {
      await tx.docente_componente.upsert({ where: { docente_id_componente_curricular_id: { docente_id: teacher.id, componente_curricular_id: biology.componente_curricular_id } }, create: { docente_id: teacher.id, componente_curricular_id: biology.componente_curricular_id }, update: {} });
      await tx.asignacion_curso.update({ where: { id: biologyId }, data: { docente_id: teacher.id } });
      if (extra) await tx.asignacion_curso.delete({ where: { id: extraId } });
    });
    const finalizacion = new FinalizacionAsignacionPeriodoService(db, exigibles, new CoberturaEntregablesService(db, exigibles), notas);
    console.log('FINALIZACION_BIOLOGIA', JSON.stringify(await finalizacion.finalizar(biologyId, period.id, tutor.id)));
    const preview = await notas.previsualizar(biologyId, period.id, tutor.id);
    if (!preview.completo) throw new Error('Biología tiene consolidación incompleta');
    await notas.guardar(biologyId, period.id, tutor.id);
  }
  const before = await cierre.verificar(period.id);
  console.log(JSON.stringify(before, null, 2));
  if (process.argv.includes('--apply')) {
    if (!before.puedeCerrar && before.estado !== 'CERRADO') throw new Error('Cierre bloqueado por las validaciones del servicio');
    const result = await cierre.cerrar(period.id, director.id);
    console.log('CIERRE', JSON.stringify({ periodo: period.id, estado: result.estado, fechaCierre: result.fechaCierre }));
    console.log('PERIODOS', JSON.stringify(await db.periodo_academico.findMany({ where: { anio_escolar_id: years[0].id }, select: { orden: true, estado: true, fecha_cierre: true }, orderBy: { orden: 'asc' } })));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
