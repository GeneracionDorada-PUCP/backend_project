import { UnprocessableEntityException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { AlmacenDocumentos } from '../dominio/almacen-documentos.js';
import type { RepositorioSolicitudes } from '../dominio/repositorio-solicitudes.js';
import { MatriculasService } from './matriculas.service.js';
import type { ReglasMatriculaService } from './reglas-matricula.service.js';

/**
 * @author Equipo Administración
 * @date 2026-12-09
 * @description La bandeja de descuentos emite órdenes de pago solo para las matrículas que ya no
 * tienen una ficha por revisar.
 */
describe('MatriculasService.aprobarDescuentos', () => {
  const findMany = vi.fn<() => Promise<unknown[]>>();
  const estudiantes = vi.fn<() => Promise<unknown[]>>();
  const conFicha = vi.fn<(ids: string[]) => Promise<Map<string, unknown>>>();
  let servicio: MatriculasService;

  beforeEach(() => {
    vi.resetAllMocks();
    findMany.mockResolvedValue([
      { id: 'con-ficha', estudiante_id: 'rodrigo', seccion_grado_anio_id: null },
    ]);
    conFicha.mockResolvedValue(new Map([['con-ficha', {}]]));
    estudiantes.mockResolvedValue([{ persona: { nombres: 'Mateo', apellido_paterno: 'Ramos' } }]);
    servicio = new MatriculasService(
      {
        matricula: { findMany },
        estudiante: { findMany: estudiantes },
      } as unknown as PrismaService,
      {} as ReglasMatriculaService,
      {} as AlmacenDocumentos,
      { obtenerUltimasSolicitudes: conFicha } as unknown as RepositorioSolicitudes,
    );
  });

  it('una ficha por revisar no bloquea a los demás ni recibe orden de pago', async () => {
    await expect(servicio.aprobarDescuentos()).resolves.toEqual({ procesadas: 0, matriculas: [] });
  });

  it('rechaza la matrícula pedida expresamente si su ficha sigue en revisión', async () => {
    await expect(servicio.aprobarDescuentos(['con-ficha'])).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });

  it('exige la sección confirmada de los estudiantes de la bandeja', async () => {
    findMany.mockResolvedValue([
      {
        id: 'sin-ficha',
        estudiante_id: 'mateo',
        seccion_grado_anio_id: 'a',
        seccion_confirmada: false,
      },
    ]);

    await expect(servicio.aprobarDescuentos()).rejects.toMatchObject({
      response: { message: expect.arrayContaining(['Sin sección: Mateo Ramos']) },
    });
  });
});
