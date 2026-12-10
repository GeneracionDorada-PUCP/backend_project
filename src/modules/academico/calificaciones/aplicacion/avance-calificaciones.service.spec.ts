import { ConflictException, ForbiddenException } from '@nestjs/common';
import { estado_periodo, tipo_registro } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { AvanceCalificacionesService } from './avance-calificaciones.service.js';

const calificada = (matricula: string) => ({
  matricula_id: matricula,
  estado: 'CALIFICADA',
  nota_original: 15,
  nivel_logro_id: null,
});

function nodo(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    titulo: id,
    descripcion: null,
    estado: 'HABILITADO',
    fecha_limite: null,
    peso_componente: 50,
    entregable_padre_id: null,
    competencia_id: null,
    competencia: null,
    other_entregable: [],
    evidencia: [],
    ...extra,
  };
}

const unidad = nodo('unidad', {
  competencia_id: 'c1',
  competencia: { id: 'c1', nombre: 'Indaga' },
  other_entregable: [{ id: 'hoja-1' }],
});
const hojaHeredada = nodo('hoja-1', {
  entregable_padre_id: 'unidad',
  evidencia: [calificada('m1')],
});
const borrador = nodo('borrador', { estado: 'BORRADOR' });

function crear(nodos: unknown[] = [unidad, hojaHeredada, borrador], docenteId = 'docente') {
  const seccion = {
    id: 'seccion',
    nombre: 'A',
    anio_escolar_id: 'anio',
    grado: { nombre: '3.º' },
    anio_escolar: {
      anio: 2026,
      configuracion_evaluacion: { tipo_registro: tipo_registro.CUANTITATIVO },
    },
    matricula: [{ id: 'm1' }, { id: 'm2' }],
  };
  const asignacion = {
    id: 'asignacion',
    docente_id: 'docente',
    docente_componente: {
      docente: { persona: { nombres: 'Ana', apellido_paterno: 'Torres' } },
      componente_curricular: {
        nombre: 'Biología',
        area_curricular_id: 'area',
        area_curricular: { nombre: 'Ciencia' },
      },
    },
    horario: { seccion_grado_anio: seccion },
    entregable: nodos,
    estado_asignacion_periodo: [],
  };
  const prisma = {
    cuenta_usuario: { findUnique: vi.fn().mockResolvedValue({ persona_id: 'persona' }) },
    docente: { findFirst: vi.fn().mockResolvedValue({ id: docenteId }) },
    periodo_academico: {
      findUnique: vi.fn().mockResolvedValue({
        anio_escolar_id: 'anio',
        orden: 1,
        estado: estado_periodo.ABIERTO,
        fecha_inicio: new Date('2026-03-01'),
        fecha_fin: new Date('2026-05-01'),
      }),
    },
    asignacion_curso: {
      findMany: vi.fn().mockResolvedValue([asignacion]),
      findUnique: vi.fn().mockResolvedValue(asignacion),
    },
  };
  const exoneraciones = {
    verificarCoberturasPorLote: vi
      .fn()
      .mockResolvedValue(new Map([['m2:hoja-1', { resultado: 'APLICA', motivo: 'Autorizada' }]])),
  };
  const service = new AvanceCalificacionesService(
    prisma as unknown as PrismaService,
    exoneraciones as never,
  );
  return { service, exoneraciones };
}

describe('AvanceCalificacionesService', () => {
  it('lista solo hojas publicadas, con unidad, avance y competencia heredada', async () => {
    const { service } = crear();

    const hojas = await service.listarHojas('cuenta', 'asignacion', 'periodo');

    expect(hojas.map((hoja) => hoja.id)).toEqual(['hoja-1']);
    expect(hojas[0]).toMatchObject({
      unidad: { id: 'unidad', titulo: 'unidad' },
      competencia: { id: 'c1', nombre: 'Indaga' },
      total: 1,
      calificados: 1,
      exonerados: 1,
      pendientes: 0,
    });
  });

  it('consulta a PV-05 con la competencia heredada y el ancestro de la hoja', async () => {
    const { service, exoneraciones } = crear();

    await service.listarHojas('cuenta', 'asignacion', 'periodo');

    expect(exoneraciones.verificarCoberturasPorLote.mock.calls[0][1].hojas).toEqual([
      { id: 'hoja-1', competenciasIds: ['c1'], ancestroIds: ['unidad'] },
    ]);
  });

  it('rechaza consultar las hojas de un curso de otro docente', async () => {
    const { service } = crear(undefined, 'otro');

    await expect(service.listarHojas('cuenta', 'asignacion', 'periodo')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('resume el curso y separa los borradores del avance', async () => {
    const { service } = crear();

    const [resumen] = await service.resumirCursos('cuenta', 'anio', 'periodo');

    expect(resumen).toMatchObject({
      curso: 'Biología',
      areaCurricular: 'Ciencia',
      estudiantes: 2,
      entregablesHoja: 1,
      entregablesBorrador: 1,
      entregablesCompletos: 1,
      estudiantesCompletos: 2,
      porcentaje: 100,
      estadoFinalizacion: 'EN_PROCESO',
      periodoEstado: estado_periodo.ABIERTO,
    });
  });

  it('rechaza un periodo que no pertenece al año indicado', async () => {
    const { service } = crear();

    await expect(service.resumirCursos('cuenta', 'otro-anio', 'periodo')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
