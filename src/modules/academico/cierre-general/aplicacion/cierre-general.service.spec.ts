import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, estado_periodo } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { CODIGO_CIERRE_BLOQUEADO, CierreGeneralService } from './cierre-general.service.js';

const PERIODO = 'periodo-1';

function asignacion(id: string) {
  return {
    id,
    docente_componente: {
      docente: { persona: { nombres: 'Ana', apellido_paterno: 'Pérez' } },
      componente_curricular: { nombre: `Curso ${id}` },
    },
    horario: { seccion_grado_anio: { nombre: 'A', grado: { nombre: '3.º' } } },
  };
}

interface Opciones {
  estado?: estado_periodo;
  asignaciones?: string[];
  finalizadas?: string[];
  configuraciones?: Record<string, string>;
  existe?: boolean;
}

function crear(opciones: Opciones = {}) {
  const ids = opciones.asignaciones ?? ['a1', 'a2'];
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    periodo_academico: {
      findUnique: vi.fn().mockResolvedValue(
        opciones.existe === false
          ? null
          : {
              anio_escolar_id: 'anio',
              orden: 1,
              estado: opciones.estado ?? estado_periodo.ABIERTO,
              fecha_cierre: null,
              anio_escolar: { anio: 2026 },
            },
      ),
      update: vi.fn().mockResolvedValue({
        estado: estado_periodo.CERRADO,
        fecha_cierre: new Date('2026-05-30T12:00:00Z'),
      }),
      updateMany: vi.fn(),
    },
    asignacion_curso: { findMany: vi.fn().mockResolvedValue(ids.map(asignacion)) },
    estado_asignacion_periodo: {
      findMany: vi.fn().mockResolvedValue(
        (opciones.finalizadas ?? ids).map((id) => ({
          asignacion_curso_id: id,
          estado: 'FINALIZADO',
        })),
      ),
    },
    nota_competencia_periodo: { findMany: vi.fn().mockResolvedValue([]) },
  };
  const prisma = {
    ...tx,
    $transaction: vi.fn((callback: (cliente: typeof tx) => unknown) => callback(tx)),
  };
  const competencias = {
    consultar: vi.fn((id: string) =>
      Promise.resolve({
        estadoConfiguracion: opciones.configuraciones?.[id] ?? 'CONFIGURADA',
        observaciones: opciones.configuraciones?.[id] === 'INCOMPLETA' ? ['Falta la oferta'] : [],
      }),
    ),
  };
  const persistidos = vi.fn().mockResolvedValue({ completo: true, resultados: [] });
  const service = new CierreGeneralService(
    prisma as unknown as PrismaService,
    competencias as never,
    { consultarResultadosOficiales: vi.fn().mockResolvedValue({ resultados: [] }), consultarPersistidos: persistidos } as never,
    { consultarCobertura: vi.fn().mockResolvedValue({ competenciasFaltantes: [] }) } as never,
    {
      validarParaCierre: vi.fn().mockResolvedValue([]),
      consolidarAutomaticamente: vi.fn().mockResolvedValue({ estado: 'CONSOLIDADA' }),
    } as never,
  );
  return { service, tx, prisma, persistidos };
}

async function capturar(promesa: Promise<unknown>) {
  const error = await promesa.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ConflictException);
  return (error as ConflictException).getResponse() as {
    codigo?: string;
    message: string;
    detalle?: { asignaciones: { curso: string; bloquea: boolean; motivo: string | null }[] };
  };
}

describe('CierreGeneralService', () => {
  it.each([
    ['CERRADO', 'POR_ABRIR', true],
    ['ABIERTO', 'POR_ABRIR', false],
    ['POR_ABRIR', 'POR_ABRIR', false],
    ['CERRADO', 'CERRADO', false],
  ])('apertura después de %s y destino %s: permitido=%s', async (previo, destino, permitido) => {
    const { service, tx } = crear();
    Object.assign(tx, {
      anio_escolar: { findUnique: vi.fn().mockResolvedValue({ activo: 'ACTIVO' }) },
      log_auditoria: { create: vi.fn().mockResolvedValue({}) },
    });
    Object.assign(tx.periodo_academico, {
      findMany: vi.fn().mockResolvedValue([
        { id: 'p1', orden: 1, estado: previo },
        { id: 'p2', orden: 2, estado: destino },
      ]),
    });
    tx.periodo_academico.update.mockResolvedValue({ estado: estado_periodo.ABIERTO, fecha_cierre: null });
    if (permitido) {
      await service.abrir('p2', 'director');
      expect(tx.periodo_academico.update).toHaveBeenCalledWith({
        where: { id: 'p2' }, data: { estado: 'ABIERTO', fecha_cierre: null },
      });
    } else {
      await expect(service.abrir('p2', 'director')).rejects.toBeInstanceOf(ConflictException);
      expect(tx.periodo_academico.update).not.toHaveBeenCalled();
    }
  });
  it('bloquea el cierre con contenidos finalizados pero sin notas oficiales', async () => {
    const { service, tx, persistidos } = crear();
    persistidos.mockResolvedValue({ completo: false, resultados: [] });
    const error = await capturar(service.cerrar(PERIODO, 'director'));
    expect(error.codigo).toBe(CODIGO_CIERRE_BLOQUEADO);
    expect(tx.periodo_academico.update).not.toHaveBeenCalled();
  });
  it('no permite el cierre si un curso evaluable está EN_PROCESO y muestra cuál falta', async () => {
    const { service, tx } = crear({ finalizadas: ['a1'] });

    const error = await capturar(service.cerrar(PERIODO, 'director'));

    expect(error.codigo).toBe(CODIGO_CIERRE_BLOQUEADO);
    expect(error.detalle?.asignaciones.filter((fila) => fila.bloquea)).toEqual([
      expect.objectContaining({ curso: 'Curso a2' }),
    ]);
    expect(tx.periodo_academico.update).not.toHaveBeenCalled();
  });

  it('permite el cierre cuando todos los cursos requeridos están finalizados', async () => {
    const { service, tx } = crear();

    const respuesta = await service.cerrar(PERIODO, 'director');

    expect(respuesta.estado).toBe(estado_periodo.CERRADO);
    expect(tx.periodo_academico.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: PERIODO },
        data: expect.objectContaining({ estado: estado_periodo.CERRADO }),
      }),
    );
  });

  it('no exige notas a un componente NO_EVALUABLE', async () => {
    const { service } = crear({
      finalizadas: ['a1'],
      configuraciones: { a2: 'NO_EVALUABLE' },
    });

    await expect(service.cerrar(PERIODO, 'director')).resolves.toMatchObject({
      estado: estado_periodo.CERRADO,
    });
  });

  it('una configuración INCOMPLETA impide el cierre aunque esté finalizado', async () => {
    const { service } = crear({ configuraciones: { a1: 'INCOMPLETA' } });

    const error = await capturar(service.cerrar(PERIODO, 'director'));

    expect(error.detalle?.asignaciones[0].motivo).toContain('Falta la oferta');
  });

  it('no modifica otros bimestres al cerrar uno', async () => {
    const { service, tx } = crear();

    await service.cerrar(PERIODO, 'director');

    expect(tx.periodo_academico.update).toHaveBeenCalledOnce();
    expect(tx.periodo_academico.updateMany).not.toHaveBeenCalled();
  });

  it('vuelve a verificar bajo el bloqueo del periodo antes de cerrar', async () => {
    const { service, tx } = crear();

    await service.cerrar(PERIODO, 'director');

    const sentencias = tx.$executeRaw.mock.calls.map((llamada) => String(llamada[0]));
    expect(sentencias.some((sql) => sql.includes('FOR UPDATE'))).toBe(true);
    expect(tx.$executeRaw.mock.invocationCallOrder[1]).toBeLessThan(
      tx.estado_asignacion_periodo.findMany.mock.invocationCallOrder[0],
    );
  });

  it('es idempotente: repetir sobre un bimestre CERRADO no cambia la fecha', async () => {
    const { service, tx } = crear({ estado: estado_periodo.CERRADO });

    await expect(service.cerrar(PERIODO, 'director')).resolves.toMatchObject({
      estado: estado_periodo.CERRADO,
    });
    expect(tx.periodo_academico.update).not.toHaveBeenCalled();
  });

  it('no cierra un bimestre POR_ABRIR', async () => {
    const { service, tx } = crear({ estado: estado_periodo.POR_ABRIR });

    await expect(service.cerrar(PERIODO, 'director')).rejects.toThrow('ABIERTO');
    expect(tx.periodo_academico.update).not.toHaveBeenCalled();
  });

  it('no cierra un bimestre sin cursos asignados', async () => {
    const { service } = crear({ asignaciones: [] });

    const error = await capturar(service.cerrar(PERIODO, 'director'));

    expect(error.message).toContain('no tiene cursos');
  });

  it('la verificación es de solo lectura', async () => {
    const { service, tx, prisma } = crear({ finalizadas: ['a1'] });

    const verificacion = await service.verificar(PERIODO);

    expect(verificacion.puedeCerrar).toBe(false);
    expect(verificacion.resumen).toMatchObject({ total: 2, finalizadas: 1, enProceso: 1 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.periodo_academico.update).not.toHaveBeenCalled();
  });

  it('traduce un bloqueo vencido a 409 y un periodo inexistente a 404', async () => {
    const vencido = crear();
    vencido.prisma.$transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('lock', {
        code: 'P2010',
        clientVersion: 'x',
        meta: { code: '55P03' },
      }),
    );
    await expect(vencido.service.cerrar(PERIODO, 'director')).rejects.toThrow('Otra operación');

    await expect(crear({ existe: false }).service.verificar(PERIODO)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
