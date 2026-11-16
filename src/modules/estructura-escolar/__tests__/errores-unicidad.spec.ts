import { ConflictException } from '@nestjs/common';
import { Prisma, modalidad_periodo } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AniosEscolaresService } from '../anios-escolares/aplicacion/anios-escolares.service.js';
import { InstitucionesService } from '../instituciones/aplicacion/instituciones.service.js';
import { PoliticasPromocionService } from '../politicas-promocion/aplicacion/politicas-promocion.service.js';

/** Error que Prisma lanza cuando se viola una restricción de unicidad. */
function errorDeUnicidad(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'prueba',
  });
}

describe('Conflictos de unicidad al registrar o actualizar', () => {
  describe('políticas de promoción', () => {
    const datos = { nombre: 'Política 2027', version: '1.0', fechaVigenciaInicio: '2027-01-01' };

    it('al registrar una repetida responde con un conflicto', async () => {
      const prisma = {
        politica_promocion: { create: vi.fn().mockRejectedValue(errorDeUnicidad()) },
      };

      await expect(new PoliticasPromocionService(prisma as never).create(datos)).rejects.toThrow(
        ConflictException,
      );
    });

    it('al actualizar con datos que chocan responde con un conflicto', async () => {
      const prisma = {
        politica_promocion: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'p1',
            fecha_vigencia_inicio: new Date('2027-01-01'),
            fecha_vigencia_fin: null,
          }),
          update: vi.fn().mockRejectedValue(errorDeUnicidad()),
        },
      };

      await expect(
        new PoliticasPromocionService(prisma as never).update('p1', { nombre: 'Repetida' }),
      ).rejects.toThrow(ConflictException);
    });

    it('un error distinto al de unicidad se propaga sin convertirse', async () => {
      const caida = new Error('conexión perdida');
      const prisma = { politica_promocion: { create: vi.fn().mockRejectedValue(caida) } };

      await expect(new PoliticasPromocionService(prisma as never).create(datos)).rejects.toBe(
        caida,
      );
    });
  });

  describe('instituciones', () => {
    it('al registrar un código modular repetido responde con un conflicto que lo nombra', async () => {
      const prisma = { institucion: { create: vi.fn().mockRejectedValue(errorDeUnicidad()) } };

      await expect(
        new InstitucionesService(prisma as never, { invalidar: vi.fn() } as never).create({
          nombre: 'Colegio',
          codigoModular: '0123456',
        }),
      ).rejects.toThrow("El código modular '0123456' ya está registrado");
    });

    it('al actualizar con un código modular repetido responde con un conflicto', async () => {
      const prisma = {
        institucion: {
          findUnique: vi.fn().mockResolvedValue({ id: 'i1' }),
          update: vi.fn().mockRejectedValue(errorDeUnicidad()),
        },
      };

      await expect(
        new InstitucionesService(prisma as never, { invalidar: vi.fn() } as never).update('i1', {
          codigoModular: '0123456',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('un error distinto al de unicidad se propaga sin convertirse', async () => {
      const caida = new Error('conexión perdida');
      const prisma = { institucion: { create: vi.fn().mockRejectedValue(caida) } };

      await expect(
        new InstitucionesService(prisma as never, { invalidar: vi.fn() } as never).create({
          nombre: 'Colegio',
          codigoModular: '0123456',
        }),
      ).rejects.toBe(caida);
    });
  });

  describe('años escolares', () => {
    const datos = {
      institucionId: 'i1',
      politicaPromocionId: 'p1',
      anio: 2027,
      fechaInicio: '2027-03-01',
      fechaFin: '2027-12-20',
      numPeriodos: modalidad_periodo.BIMESTRE,
    };

    it('al registrar un año repetido responde con un conflicto', async () => {
      const prisma = {
        institucion: { findUnique: vi.fn().mockResolvedValue({ id: 'i1' }) },
        politica_promocion: { findUnique: vi.fn().mockResolvedValue({ id: 'p1' }) },
        anio_escolar: { create: vi.fn().mockRejectedValue(errorDeUnicidad()) },
      };

      await expect(new AniosEscolaresService(prisma as never).create(datos)).rejects.toThrow(
        ConflictException,
      );
    });

    it('un error distinto al de unicidad se propaga sin convertirse', async () => {
      const caida = new Error('conexión perdida');
      const prisma = {
        institucion: { findUnique: vi.fn().mockResolvedValue({ id: 'i1' }) },
        politica_promocion: { findUnique: vi.fn().mockResolvedValue({ id: 'p1' }) },
        anio_escolar: { create: vi.fn().mockRejectedValue(caida) },
      };

      await expect(new AniosEscolaresService(prisma as never).create(datos)).rejects.toBe(caida);
    });
  });
});
