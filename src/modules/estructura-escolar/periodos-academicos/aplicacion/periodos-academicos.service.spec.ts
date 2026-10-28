import { ConflictException, BadRequestException } from '@nestjs/common';
import { estado_periodo } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PeriodosAcademicosService } from './periodos-academicos.service.js';

const ANIO_ID = '00000000-0000-4000-8000-000000000001';
const PERIODO_ID = '00000000-0000-4000-8000-000000000002';
const anio = {
  id: ANIO_ID,
  fecha_inicio: new Date('2026-03-01'),
  fecha_fin: new Date('2026-12-20'),
  activo: 'ACTIVO' as const,
};

function crearDoble() {
  return {
    anio_escolar: { findUnique: vi.fn().mockResolvedValue(anio) },
    periodo_academico: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation(async ({ data }: { data: object }) => ({
        id: PERIODO_ID,
        ...data,
        fecha_cierre: null,
        anio_escolar: anio,
      })),
      update: vi.fn(),
    },
  };
}

const datosBase = {
  anioEscolarId: ANIO_ID,
  fechaInicio: '2026-03-01',
  fechaFin: '2026-05-31',
  orden: 1,
};

describe('PeriodosAcademicosService', () => {
  let prisma: ReturnType<typeof crearDoble>;
  let servicio: PeriodosAcademicosService;

  beforeEach(() => {
    prisma = crearDoble();
    servicio = new PeriodosAcademicosService(prisma as never);
  });

  it('crea periodos POR_ABRIR por defecto', async () => {
    await servicio.create(datosBase);
    expect(prisma.periodo_academico.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ estado: estado_periodo.POR_ABRIR }),
    }));
  });

  it('rechaza crear ABIERTO si el año no está ACTIVO', async () => {
    prisma.anio_escolar.findUnique.mockResolvedValue({ ...anio, activo: 'POR_ABRIR' });
    await expect(servicio.create({ ...datosBase, estado: estado_periodo.ABIERTO })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.periodo_academico.create).not.toHaveBeenCalled();
  });

  it('rechaza fechas solapadas', async () => {
    prisma.periodo_academico.findFirst.mockResolvedValue({ orden: 1 });
    await expect(servicio.create({ ...datosBase, orden: 2 })).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza una creación directamente en CERRADO', async () => {
    await expect(servicio.create({ ...datosBase, estado: estado_periodo.CERRADO })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('permite solo POR_ABRIR -> ABIERTO -> CERRADO', () => {
    const validar = (servicio as unknown as { validarTransicion: Function }).validarTransicion.bind(servicio);
    expect(() => validar(estado_periodo.POR_ABRIR, estado_periodo.ABIERTO, 'ACTIVO')).not.toThrow();
    expect(() => validar(estado_periodo.ABIERTO, estado_periodo.CERRADO, 'ACTIVO')).not.toThrow();
    expect(() => validar(estado_periodo.CERRADO, estado_periodo.ABIERTO, 'ACTIVO')).toThrow(BadRequestException);
    expect(() => validar(estado_periodo.POR_ABRIR, estado_periodo.ABIERTO, 'POR_ABRIR')).toThrow(ConflictException);
  });
});
