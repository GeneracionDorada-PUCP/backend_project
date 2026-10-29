import { ConflictException, ForbiddenException } from '@nestjs/common';
import { estado_asignacion_periodo_enum, estado_periodo } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { FinalizacionAsignacionPeriodoService } from './finalizacion-asignacion-periodo.service.js';

const CUENTA_ID = '11111111-1111-4111-8111-111111111111';
const PERSONA_ID = '22222222-2222-4222-8222-222222222222';
const DOCENTE_ID = '33333333-3333-4333-8333-333333333333';
const ASIGNACION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PERIODO_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ANIO_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

interface MockOptions {
  docenteId?: string;
  periodoEstado?: estado_periodo;
  periodoAnioId?: string;
  estado?: {
    estado: estado_asignacion_periodo_enum;
    finalizado_por_id: string | null;
    fecha_finalizacion: Date | null;
  } | null;
}

function crearServicio(opciones: MockOptions = {}) {
  const estado = opciones.estado === undefined ? null : opciones.estado;
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    cuenta_usuario: {
      findUnique: vi.fn().mockResolvedValue({ persona_id: PERSONA_ID }),
    },
    docente: {
      findFirst: vi.fn().mockResolvedValue({ id: opciones.docenteId ?? DOCENTE_ID }),
    },
    asignacion_curso: {
      findUnique: vi.fn().mockResolvedValue({
        docente_id: DOCENTE_ID,
        horario: { seccion_grado_anio: { anio_escolar_id: ANIO_ID } },
      }),
    },
    periodo_academico: {
      findUnique: vi.fn().mockResolvedValue({
        estado: opciones.periodoEstado ?? estado_periodo.ABIERTO,
        anio_escolar_id: opciones.periodoAnioId ?? ANIO_ID,
      }),
    },
    estado_asignacion_periodo: {
      findUnique: vi.fn().mockResolvedValue(estado),
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve(data)),
      update: vi.fn().mockImplementation(({ data }) => Promise.resolve(data)),
    },
  };
  const prisma = {
    ...tx,
    $transaction: vi.fn().mockImplementation((callback) => callback(tx)),
  } as unknown as PrismaService;
  return { service: new FinalizacionAsignacionPeriodoService(prisma), prisma, tx };
}

describe('FinalizacionAsignacionPeriodoService', () => {
  it('interpreta una fila inexistente como EN_PROCESO', async () => {
    const { service } = crearServicio();

    await expect(service.consultar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).resolves.toMatchObject({
      estado: estado_asignacion_periodo_enum.EN_PROCESO,
      finalizadoPorId: null,
      fechaFinalizacion: null,
      anioEscolarId: ANIO_ID,
    });
  });

  it('crea la finalización solo para el periodo seleccionado y toma bloqueos de concurrencia', async () => {
    const { service, tx } = crearServicio();

    const resultado = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

    expect(resultado.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
    expect(resultado.finalizadoPorId).toBe(CUENTA_ID);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(3);
    expect(
      tx.$executeRaw.mock.calls.some((llamada) => String(llamada[0]).includes('FOR UPDATE')),
    ).toBe(true);
    expect(tx.estado_asignacion_periodo.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        asignacion_curso_id: ASIGNACION_ID,
        periodo_academico_id: PERIODO_ID,
        estado: estado_asignacion_periodo_enum.FINALIZADO,
        finalizado_por_id: CUENTA_ID,
      }),
    });
  });

  it('actualiza una fila EN_PROCESO sin crear otra ni modificar otros periodos', async () => {
    const existente = {
      estado: estado_asignacion_periodo_enum.EN_PROCESO,
      finalizado_por_id: null,
      fecha_finalizacion: null,
    };
    const { service, tx } = crearServicio({ estado: existente });

    const resultado = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

    expect(resultado.estado).toBe(estado_asignacion_periodo_enum.FINALIZADO);
    expect(tx.estado_asignacion_periodo.update).toHaveBeenCalledTimes(1);
    expect(tx.estado_asignacion_periodo.create).not.toHaveBeenCalled();
  });

  it('hace idempotente una solicitud repetida ya finalizada', async () => {
    const fecha = new Date('2026-10-29T15:00:00.000Z');
    const existente = {
      estado: estado_asignacion_periodo_enum.FINALIZADO,
      finalizado_por_id: '99999999-9999-4999-8999-999999999999',
      fecha_finalizacion: fecha,
    };
    const { service, tx } = crearServicio({ estado: existente });

    const resultado = await service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID);

    expect(resultado.finalizadoPorId).toBe(existente.finalizado_por_id);
    expect(resultado.fechaFinalizacion).toBe(fecha);
    expect(tx.estado_asignacion_periodo.update).not.toHaveBeenCalled();
    expect(tx.estado_asignacion_periodo.create).not.toHaveBeenCalled();
  });

  it('rechaza finalizar cuando el periodo no está ABIERTO', async () => {
    const { service } = crearServicio({ periodoEstado: estado_periodo.CERRADO });

    await expect(service.finalizar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rechaza una asignación cuyo titular no es el docente autenticado', async () => {
    const { service } = crearServicio({ docenteId: '44444444-4444-4444-8444-444444444444' });

    await expect(service.consultar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rechaza combinar una asignación y un periodo de años distintos', async () => {
    const { service } = crearServicio({ periodoAnioId: '55555555-5555-4555-8555-555555555555' });

    await expect(service.consultar(ASIGNACION_ID, PERIODO_ID, CUENTA_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
