import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { estado_matricula, estado_periodo } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { EvaluacionTutoriaService } from './evaluacion-tutoria.service.js';

const SECCION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PERIODO_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const DOCENTE_TUTOR_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OTRO_DOCENTE_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const MATRICULA_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

function crearUsuario(roles: string[], cuentaId = '11111111-1111-4111-8111-111111111111'): UsuarioAutenticado {
  return {
    id: cuentaId,
    nombres: 'Test',
    apellidoPaterno: 'Usuario',
    apellidoMaterno: null,
    correo: 'test@colegio.edu.pe',
    roles,
  };
}

describe('EvaluacionTutoriaService', () => {
  it('lanza NotFoundException si la sección no existe', async () => {
    const prisma = {
      seccion_grado_anio: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const servicio = new EvaluacionTutoriaService(prisma);
    await expect(servicio.consultar(crearUsuario([Rol.DIRECTOR]), SECCION_ID)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('lanza ForbiddenException si un tutor intenta acceder a una sección que no tutorea', async () => {
    const prisma = {
      seccion_grado_anio: {
        findUnique: vi.fn().mockResolvedValue({
          id: SECCION_ID,
          tutor_docente_id: DOCENTE_TUTOR_ID,
          grado: { nombre: '1° Primaria' },
          docente: { persona: { nombres: 'Tutor', apellido_paterno: 'Oficial', apellido_materno: null } },
          anio_escolar: { periodo_academico: [{ id: PERIODO_ID, orden: 1, estado: estado_periodo.ABIERTO }] },
        }),
      },
      cuenta_usuario: {
        findUnique: vi.fn().mockResolvedValue({
          persona: { docente: { id: OTRO_DOCENTE_ID } },
        }),
      },
    } as unknown as PrismaService;

    const servicio = new EvaluacionTutoriaService(prisma);
    await expect(servicio.consultar(crearUsuario([Rol.TUTOR]), SECCION_ID)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('permite al tutor asignado consultar su sección y devuelve puedeEditar: true si el periodo está ABIERTO', async () => {
    const prisma = {
      seccion_grado_anio: {
        findUnique: vi.fn().mockResolvedValue({
          id: SECCION_ID,
          nombre: 'A',
          tutor_docente_id: DOCENTE_TUTOR_ID,
          grado: { nombre: '1° Primaria' },
          docente: { persona: { nombres: 'Tutor', apellido_paterno: 'Oficial', apellido_materno: null } },
          anio_escolar: {
            periodo_academico: [
              { id: PERIODO_ID, orden: 1, estado: estado_periodo.ABIERTO },
            ],
          },
        }),
      },
      cuenta_usuario: {
        findUnique: vi.fn().mockResolvedValue({
          persona: { docente: { id: DOCENTE_TUTOR_ID } },
        }),
      },
      matricula: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: MATRICULA_ID,
            estudiante_id: 'est-1',
            estudiante: {
              codigo_estudiante: 'E001',
              persona: {
                nombres: 'Juan',
                apellido_paterno: 'Pérez',
                apellido_materno: 'Gómez',
                dni: '12345678',
              },
            },
            evaluacion_tutoria: [
              {
                conducta: 'AD',
                apreciacion: 'Excelente conducta y participación',
              },
            ],
          },
        ]),
      },
    } as unknown as PrismaService;

    const servicio = new EvaluacionTutoriaService(prisma);
    const resultado = await servicio.consultar(crearUsuario([Rol.TUTOR]), SECCION_ID, PERIODO_ID);

    expect(resultado.puedeEditar).toBe(true);
    expect(resultado.periodo.abierto).toBe(true);
    expect(resultado.estudiantes).toHaveLength(1);
    expect(resultado.estudiantes[0].conducta).toBe('AD');
    expect(resultado.estudiantes[0].estado).toBe('CALIFICADO');
  });

  it('lanza ForbiddenException al intentar guardar en un periodo CERRADO', async () => {
    const prisma = {
      seccion_grado_anio: {
        findUnique: vi.fn().mockResolvedValue({
          id: SECCION_ID,
          tutor_docente_id: DOCENTE_TUTOR_ID,
        }),
      },
      cuenta_usuario: {
        findUnique: vi.fn().mockResolvedValue({
          persona: { docente: { id: DOCENTE_TUTOR_ID } },
        }),
      },
      periodo_academico: {
        findUnique: vi.fn().mockResolvedValue({
          id: PERIODO_ID,
          estado: estado_periodo.CERRADO,
        }),
      },
    } as unknown as PrismaService;

    const servicio = new EvaluacionTutoriaService(prisma);
    await expect(
      servicio.guardar(crearUsuario([Rol.TUTOR]), SECCION_ID, PERIODO_ID, {
        evaluaciones: [{ matriculaId: MATRICULA_ID, conducta: 'A', apreciacion: 'Bien' }],
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('guarda exitosamente upsert cuando el periodo está ABIERTO y el usuario es tutor', async () => {
    const upsertMock = vi.fn().mockResolvedValue({});
    const deleteManyMock = vi.fn().mockResolvedValue({});

    const prisma = {
      seccion_grado_anio: {
        findUnique: vi.fn().mockResolvedValue({
          id: SECCION_ID,
          tutor_docente_id: DOCENTE_TUTOR_ID,
        }),
      },
      cuenta_usuario: {
        findUnique: vi.fn().mockResolvedValue({
          persona: { docente: { id: DOCENTE_TUTOR_ID } },
        }),
      },
      periodo_academico: {
        findUnique: vi.fn().mockResolvedValue({
          id: PERIODO_ID,
          estado: estado_periodo.ABIERTO,
        }),
      },
      evaluacion_tutoria: {
        upsert: upsertMock,
        deleteMany: deleteManyMock,
      },
    } as unknown as PrismaService;

    const servicio = new EvaluacionTutoriaService(prisma);
    const res = await servicio.guardar(crearUsuario([Rol.TUTOR]), SECCION_ID, PERIODO_ID, {
      evaluaciones: [
        { matriculaId: MATRICULA_ID, conducta: 'A', apreciacion: 'Buen comportamiento' },
      ],
    });

    expect(res.totalGuardados).toBe(1);
    expect(upsertMock).toHaveBeenCalledTimes(1);
  });
});

