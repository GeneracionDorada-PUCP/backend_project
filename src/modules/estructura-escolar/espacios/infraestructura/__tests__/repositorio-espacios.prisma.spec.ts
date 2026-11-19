import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../../../prisma/prisma.service.js';
import { CodigoErrorEspacio } from '../../dominio/errores/codigo-error-espacio.js';
import { ErrorEspacio } from '../../dominio/errores/error-espacio.js';
import { RepositorioEspaciosPrisma } from '../repositorio-espacios.prisma.js';

/** Pruebas con Prisma simulado: verifican qué consulta y escribe el repositorio, sin tocar la base. */

const FECHA = new Date('2026-11-17T12:00:00.000Z');

function registro(sobrescribir: Record<string, unknown> = {}) {
  return {
    id: 'e1',
    nombre: 'Sala de música',
    tipo: 'SALA_DE_MUSICA',
    descripcion: null,
    capacidad: 25,
    activo: true,
    fecha_creacion: FECHA,
    fecha_modificacion: FECHA,
    ...sobrescribir,
  };
}

function crear() {
  const prisma = {
    espacio: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    seccion_grado_anio: { findMany: vi.fn() },
    bloque_horario: { count: vi.fn() },
  };
  return { prisma, repositorio: new RepositorioEspaciosPrisma(prisma as unknown as PrismaService) };
}

function errorPrisma(codigo: string): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('fallo', { code: codigo, clientVersion: 'test' });
}

describe('RepositorioEspaciosPrisma', () => {
  describe('listar y obtener', () => {
    it('listar aplica activo y tipo, ordena por nombre y convierte los campos', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.findMany.mockResolvedValue([registro()]);

      const lista = await repositorio.listar({ activo: true, tipo: 'SALA_DE_MUSICA' });

      expect(prisma.espacio.findMany).toHaveBeenCalledWith({
        where: { activo: true, tipo: 'SALA_DE_MUSICA' },
        orderBy: { nombre: 'asc' },
      });
      expect(lista).toEqual([
        {
          id: 'e1',
          nombre: 'Sala de música',
          tipo: 'SALA_DE_MUSICA',
          descripcion: null,
          capacidad: 25,
          activo: true,
          fechaCreacion: FECHA,
          fechaModificacion: FECHA,
        },
      ]);
    });

    it('listar sin filtros no restringe nada', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.findMany.mockResolvedValue([]);

      await repositorio.listar({});

      expect(prisma.espacio.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { nombre: 'asc' },
      });
    });

    it('obtener devuelve null si no existe', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.findUnique.mockResolvedValue(null);

      expect(await repositorio.obtener('x')).toBeNull();
    });
  });

  describe('existeNombre', () => {
    it('ignora mayúsculas, tildes y espacios repetidos', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.findMany.mockResolvedValue([{ id: 'e1', nombre: 'Aula  Mágna' }]);

      expect(await repositorio.existeNombre('aula magna')).toBe(true);
      expect(await repositorio.existeNombre('aula otra')).toBe(false);
    });

    it('no cuenta al propio espacio cuando se edita', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.findMany.mockResolvedValue([{ id: 'e1', nombre: 'Auditorio' }]);

      expect(await repositorio.existeNombre('auditorio', 'e1')).toBe(false);
      expect(await repositorio.existeNombre('auditorio', 'e2')).toBe(true);
    });
  });

  describe('escrituras', () => {
    const DATOS = {
      nombre: 'Sala de música',
      tipo: 'SALA_DE_MUSICA' as const,
      descripcion: null,
      capacidad: 25,
    };

    it('crear traduce la violación de unicidad (P2002) a nombre duplicado', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.create.mockRejectedValue(errorPrisma('P2002'));

      const falla = repositorio.crear(DATOS);

      await expect(falla).rejects.toBeInstanceOf(ErrorEspacio);
      await expect(falla).rejects.toMatchObject({
        codigo: CodigoErrorEspacio.ESPACIO_NOMBRE_DUPLICADO,
      });
    });

    it('crear guarda los datos tal cual', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.create.mockResolvedValue(registro());

      await repositorio.crear(DATOS);

      expect(prisma.espacio.create).toHaveBeenCalledWith({ data: DATOS });
    });

    it('actualizar escribe los datos y la fecha de modificación, y traduce P2002 y P2025', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.update.mockResolvedValue(registro());

      await repositorio.actualizar('e1', DATOS);

      expect(prisma.espacio.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: { ...DATOS, fecha_modificacion: expect.any(Date) as Date },
      });

      prisma.espacio.update.mockRejectedValueOnce(errorPrisma('P2002'));
      await expect(repositorio.actualizar('e1', DATOS)).rejects.toMatchObject({
        codigo: CodigoErrorEspacio.ESPACIO_NOMBRE_DUPLICADO,
      });

      prisma.espacio.update.mockRejectedValueOnce(errorPrisma('P2025'));
      await expect(repositorio.actualizar('e1', DATOS)).rejects.toMatchObject({
        codigo: CodigoErrorEspacio.ESPACIO_NO_ENCONTRADO,
      });
    });

    it('cambiarActivo escribe el estado y la fecha de modificación', async () => {
      const { prisma, repositorio } = crear();
      prisma.espacio.update.mockResolvedValue(registro({ activo: false }));

      const espacio = await repositorio.cambiarActivo('e1', false);

      expect(prisma.espacio.update).toHaveBeenCalledWith({
        where: { id: 'e1' },
        data: { activo: false, fecha_modificacion: expect.any(Date) as Date },
      });
      expect(espacio.activo).toBe(false);
    });
  });

  describe('uso y capacidad', () => {
    it('el uso cuenta solo secciones y clases de años no cerrados', async () => {
      const { prisma, repositorio } = crear();
      prisma.seccion_grado_anio.findMany.mockResolvedValue([
        {
          id: 's1',
          nombre: 'A',
          grado: { nombre: '1.°' },
          anio_escolar: { anio: 2026 },
        },
      ]);
      prisma.bloque_horario.count.mockResolvedValue(12);

      const uso = await repositorio.usoEnAniosVigentes('e1');

      expect(prisma.seccion_grado_anio.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { espacio_id: 'e1', anio_escolar: { activo: { not: 'CERRADO' } } },
        }),
      );
      expect(prisma.bloque_horario.count).toHaveBeenCalledWith({
        where: {
          espacio_id: 'e1',
          franja_horaria: {
            configuracion_horario: { anio_escolar: { activo: { not: 'CERRADO' } } },
          },
        },
      });
      expect(uso).toEqual({
        secciones: [{ id: 's1', nombre: 'A', gradoNombre: '1.°', anio: 2026 }],
        clases: 12,
      });
    });

    it('seccionesQueExcedenCapacidad cuenta también las secciones con clases en ese espacio', async () => {
      const { prisma, repositorio } = crear();
      prisma.seccion_grado_anio.findMany.mockResolvedValue([]);

      await repositorio.seccionesQueExcedenCapacidad('e1', 20);

      expect(prisma.seccion_grado_anio.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { espacio_id: 'e1' },
              {
                horario: {
                  asignacion_curso: { some: { bloque_horario: { some: { espacio_id: 'e1' } } } },
                },
              },
            ],
          }) as unknown,
        }),
      );
    });

    it('seccionesQueExcedenCapacidad pide las de aforo mayor, en años no cerrados', async () => {
      const { prisma, repositorio } = crear();
      prisma.seccion_grado_anio.findMany.mockResolvedValue([
        { nombre: 'A', aforo: 30, grado: { nombre: '1.°' }, anio_escolar: { anio: 2026 } },
      ]);

      const secciones = await repositorio.seccionesQueExcedenCapacidad('e1', 20);

      expect(prisma.seccion_grado_anio.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            aforo: { gt: 20 },
            anio_escolar: { activo: { not: 'CERRADO' } },
          }) as unknown,
        }),
      );
      expect(secciones).toEqual([{ nombre: 'A', gradoNombre: '1.°', anio: 2026, aforo: 30 }]);
    });
  });
});
