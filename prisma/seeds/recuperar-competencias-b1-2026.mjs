import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { CompetenciasExigiblesService } from '../../dist/modules/estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import { ConsolidacionNotasService } from '../../dist/modules/academico/consolidacion-notas/aplicacion/consolidacion-notas.service.js';
import { ExoneracionesService } from '../../dist/modules/academico/exoneraciones/aplicacion/exoneraciones.service.js';

// Reparación excepcional: no reabre el periodo ni sobrescribe notas existentes.
const db = new PrismaClient();
const periodId = '88f75909-5dfb-49dd-a5ba-344b97f89a72';
const yearId = '32b035fd-f6f4-4310-a2aa-2b9cf61b00a2';
const apply = process.argv.includes('--apply');
const key = r => `${r.matriculaId}:${r.competenciaId}`;
try {
  const period = await db.periodo_academico.findUnique({ where: { id: periodId } });
  if (period?.anio_escolar_id !== yearId || period.orden !== 1 || period.estado !== 'CERRADO') throw new Error('No coincide B1 cerrado de 2026');
  const actor = await db.cuenta_usuario.findUnique({ where: { correo_acceso: 'test.director@colegio.edu.pe' } });
  if (!actor) throw new Error('No existe la cuenta de director');
  const service = new ConsolidacionNotasService(db, new CompetenciasExigiblesService(db), new ExoneracionesService(db));
  await db.$transaction(async tx => {
    await tx.$executeRaw`SELECT id FROM periodo_academico WHERE id = ${periodId}::uuid FOR UPDATE`;
    const assignments = await tx.asignacion_curso.findMany({ where: { horario: { seccion_grado_anio: { anio_escolar_id: yearId } } }, select: { id: true } });
    const existing = await tx.nota_competencia_periodo.findMany({ where: { periodo_academico_id: periodId }, select: { matricula_id: true, competencia_id: true } });
    const known = new Set(existing.map(r => `${r.matricula_id}:${r.competencia_id}`));
    let added = 0;
    const plans = [];
    for (const assignment of assignments) {
      const context = await service.construirContexto(tx, assignment.id, periodId);
      const result = await service.calcular(tx, context);
      const missing = result.resultados.filter(r => !known.has(key(r)));
      if (missing.some(r => !r.completo || r.faltantes.includes('EMPATE_SIN_RESOLVER'))) throw new Error(`Hay resultados sin resolver en ${assignment.id}; no se reparará automáticamente`);
      for (const row of missing) known.add(key(row));
      plans.push({ result, missing });
      console.log(JSON.stringify({ assignment: assignment.id, missing: missing.map(r => ({ matricula: r.matriculaId, competencia: r.competencia, estado: r.estado, nivel: r.nivelLogro?.nombre ?? null })) }));
    }
    if (apply) {
      for (const { result, missing } of plans) {
        if (!missing.length) continue;
        await service.persistirResultadosOficiales(tx, { ...result, resultados: missing });
        added += missing.length;
      }
      await tx.log_auditoria.create({ data: { cuenta_usuario_id: actor.id, accion: 'RECUPERAR_COMPETENCIAS_B1', entidad_afectada: 'periodo_academico', entidad_id: periodId, datos_despues: { agregados: added, existentesConservados: existing.length }, resultado: 'EXITO' } });
    }
    console.log(JSON.stringify({ apply, existing: existing.length, missing: plans.reduce((n,p) => n+p.missing.length,0), added }));
  }, { timeout: 240000, maxWait: 5000 });
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await db.$disconnect(); }
