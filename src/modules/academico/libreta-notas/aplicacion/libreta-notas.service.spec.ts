import { NotFoundException } from '@nestjs/common';
import { Prisma, estado_periodo, tipo_registro } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { LibretaNotasService } from './libreta-notas.service.js';

const persona = { nombres: 'Ana', apellido_paterno: 'Pérez', apellido_materno: 'Soto' };

function usuario(...roles: string[]): UsuarioAutenticado {
  return { id: 'cuenta', roles } as unknown as UsuarioAutenticado;
}

function asignacion(id: string, nombre: string) {
  return {
    id,
    docente_componente: {
      docente: { persona },
      componente_curricular: {
        nombre,
        horas_semanas: 4,
        area_curricular_id: 'area',
        area_curricular: { nombre: 'Ciencia' },
      },
    },
  };
}

const matricula = {
  id: 'matricula',
  estudiante_id: 'estudiante',
  seccion_grado_anio_id: 'seccion',
  estudiante: { codigo_estudiante: 'EST-1', persona: { ...persona, dni: '1', correo: null } },
  anio_escolar: {
    id: 'anio',
    anio: 2026,
    periodo_academico: [
      {
        id: 'p1',
        orden: 1,
        estado: estado_periodo.CERRADO,
        fecha_inicio: new Date('2026-03-01'),
        fecha_fin: new Date('2026-05-01'),
      },
      {
        id: 'p2',
        orden: 2,
        estado: estado_periodo.ABIERTO,
        fecha_inicio: new Date('2026-05-02'),
        fecha_fin: new Date('2026-07-01'),
      },
    ],
    configuracion_evaluacion: { tipo_registro: tipo_registro.CUANTITATIVO },
  },
  seccion_grado_anio: {
    nombre: 'A',
    grado: { nombre: '3.º' },
    docente: { persona },
    horario: {
      asignacion_curso: [asignacion('propio', 'Biología'), asignacion('ajeno', 'Física')],
    },
  },
};

function entregable(id: string, curso: string, periodo: string, nota: number | null) {
  return {
    id,
    titulo: id,
    descripcion: null,
    estado: 'HABILITADO',
    peso_componente: new Prisma.Decimal(100),
    fecha_limite: null,
    asignacion_curso_id: curso,
    periodo_academico_id: periodo,
    entregable_padre_id: null,
    competencia_id: 'c1',
    competencia: { id: 'c1', nombre: 'Indaga' },
    other_entregable: [],
    evidencia:
      nota === null
        ? []
        : [
            {
              estado: 'CALIFICADA',
              nota_original: new Prisma.Decimal(nota),
              nivel_logro_id: null,
              nivel_logro: null,
            },
          ],
  };
}

function crear(encontrada: unknown = matricula) {
  const prisma = {
    cuenta_usuario: { findUnique: vi.fn().mockResolvedValue({ persona_id: 'persona' }) },
    apoderado: {
      findFirst: vi.fn().mockResolvedValue({
        estudiante_apoderado: [{ estudiante_id: 'estudiante' }],
      }),
    },
    docente: {
      findFirst: vi.fn().mockResolvedValue({
        id: 'docente',
        seccion_grado_anio: [],
        docente_componente: [
          {
            asignacion_curso: [{ id: 'propio', horario: { seccion_grado_anio_id: 'seccion' } }],
          },
        ],
      }),
    },
    matricula: { findFirst: vi.fn().mockResolvedValue(encontrada), findMany: vi.fn() },
    entregable: {
      findMany: vi
        .fn()
        .mockResolvedValue([
          entregable('h1', 'propio', 'p1', 16),
          entregable('h2', 'propio', 'p2', 18),
          entregable('h3', 'ajeno', 'p1', 12),
          entregable('h4', 'ajeno', 'p2', null),
        ]),
    },
    exoneracion: { count: vi.fn().mockResolvedValue(0) },
    nota_competencia_anual: { findMany: vi.fn().mockResolvedValue([]) },
    evaluacion_tutoria: { findMany: vi.fn().mockResolvedValue([]) },
  };
  const seccionTutor = { buscarSeccionDelTutor: vi.fn().mockResolvedValue(null) };
  const consolidacion = {
    listarOficialesDeMatricula: vi.fn().mockResolvedValue([
      {
        competenciaId: 'c1',
        periodoAcademicoId: 'p1',
        estado: 'CALIFICADO',
        promedioMostrado: '16.00',
        nivelLogro: 'A',
      },
    ]),
  };
  const competencias = {
    consultar: vi.fn().mockResolvedValue({ competencias: [{ id: 'c1', nombre: 'Indaga' }] }),
  };
  const exoneraciones = { verificarCoberturasPorLote: vi.fn() };
  const service = new LibretaNotasService(
    prisma as unknown as PrismaService,
    consolidacion as never,
    competencias as never,
    exoneraciones as never,
    seccionTutor as never,
  );
  return { service, prisma, consolidacion, exoneraciones, seccionTutor };
}

describe('LibretaNotasService', () => {
  it('permite a un tutor consultar su curso fuera de su tutoría sin mostrar otros cursos', async () => {
    const { service, seccionTutor } = crear();
    seccionTutor.buscarSeccionDelTutor.mockResolvedValue(null);
    const libreta = await service.consultar(usuario('Tutor', 'Docente'), 'matricula', 'propio');
    expect(libreta.cursos.map(c => c.asignacionCursoId)).toEqual(['propio']);
    expect(libreta.cursos[0].detalleDisponible).toBe(true);
    expect(libreta.competencias[0].bimestres[0].nivelLogro).toBe('A');
  });

  it('rechaza un curso ajeno aunque el usuario también sea tutor', async () => {
    const { service } = crear();
    await expect(service.consultar(usuario('Tutor', 'Docente'), 'matricula', 'ajeno'))
      .rejects.toBeInstanceOf(NotFoundException);
  });
  it('para Tutor limita las matrículas a la única sección resuelta por asistencia', async () => {
    const { service, prisma, seccionTutor } = crear();
    seccionTutor.buscarSeccionDelTutor.mockResolvedValue({
      id: 'seccion-1',
      nombre: 'A',
      grado: '1.º',
      anioInicio: '2026-03-01',
      anioFin: '2026-12-18',
    });
    prisma.matricula.findMany.mockResolvedValue([]);

    await service.listarAnios(usuario('Tutor', 'Docente'));

    expect(seccionTutor.buscarSeccionDelTutor).toHaveBeenCalledWith('cuenta');
    expect(prisma.matricula.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [{ seccion_grado_anio_id: { in: ['seccion-1'] } }],
        }),
      }),
    );
  });

  it('muestra los resultados por curso y bimestre, con final solo si están todos', async () => {
    const { service } = crear();

    const libreta = await service.consultar(usuario('Director'), 'matricula');

    const biologia = libreta.cursos.find((curso) => curso.curso === 'Biología');
    const fisica = libreta.cursos.find((curso) => curso.curso === 'Física');
    expect(biologia?.bimestres.map((b) => b.resultado)).toEqual(['16.00', '18.00']);
    expect(biologia?.calificacionFinal).toBe('17.00');
    expect(fisica?.bimestres.map((b) => b.estado)).toEqual(['CALIFICADO', 'PENDIENTE']);
    expect(fisica?.calificacionFinal).toBeNull();
  });

  it('muestra por separado los bimestres de cada competencia desde lo oficial de A3', async () => {
    const { service, consolidacion } = crear();

    const libreta = await service.consultar(usuario('Director'), 'matricula');

    expect(consolidacion.listarOficialesDeMatricula).toHaveBeenCalledOnce();
    expect(libreta.competencias[0].bimestres).toEqual([
      expect.objectContaining({ orden: 1, estado: 'CALIFICADO', nivelLogro: 'A' }),
      expect.objectContaining({ orden: 2, estado: 'PENDIENTE', nivelLogro: null }),
    ]);
    expect(libreta.competencias[0].completo).toBe(false);
  });

  it('conserva todas las competencias calculadas del bimestre abierto', async () => {
    const { service, consolidacion } = crear();
    consolidacion.consultarResultadosOficiales = vi.fn().mockResolvedValue({
      periodoAcademicoId: 'p2',
      resultados: [
        {
          matriculaId: 'matricula',
          competenciaId: 'c1',
          estado: 'CALIFICADO',
          promedioMostrado: '18.00',
          nivelLogro: { nombre: 'A' },
          entregablesAplicables: 1,
          evidenciasCalificadas: 1,
        },
        {
          matriculaId: 'matricula',
          competenciaId: 'c2',
          estado: 'NO_TRABAJADA',
          promedioMostrado: null,
          nivelLogro: null,
          entregablesAplicables: 0,
          evidenciasCalificadas: 0,
        },
      ],
    });

    const vigentes = await (
      service as unknown as {
        resultadosCompetenciasVigentes: (
          matriculaId: string,
          periodos: typeof matricula.anio_escolar.periodo_academico,
          cursos: Array<{ asignacionCursoId: string }>,
        ) => Promise<Array<{ competenciaId: string; periodoAcademicoId: string }>>;
      }
    ).resultadosCompetenciasVigentes(
      'matricula',
      matricula.anio_escolar.periodo_academico,
      [{ asignacionCursoId: 'propio' }],
    );

    expect(vigentes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ competenciaId: 'c1', periodoAcademicoId: 'p2' }),
        expect.objectContaining({ competenciaId: 'c2', periodoAcademicoId: 'p2' }),
      ]),
    );
  });

  it('mantiene NO_TRABAJADA distinta de una celda vacía en la libreta', async () => {
    const { service, consolidacion } = crear();
    vi.spyOn(consolidacion, 'listarOficialesDeMatricula').mockResolvedValue([
      {
        competenciaId: 'c1',
        periodoAcademicoId: 'p1',
        estado: 'NO_TRABAJADA',
        promedioMostrado: null,
        nivelLogro: null,
      },
    ]);

    const libreta = await service.consultar(usuario('Director'), 'matricula');

    expect(libreta.competencias[0].bimestres[0]?.estado).toBe('NO_TRABAJADA');
  });

  it('no genera una nota anual oficial', async () => {
    const { service } = crear();

    const libreta = await service.consultar(usuario('Director'), 'matricula');

    expect(libreta.resultadoAnualOficial).toBeNull();
  });

  it('el docente ve el detalle de los cursos de la sección del estudiante', async () => {
    const { service } = crear();

    const libreta = await service.consultar(usuario('Docente'), 'matricula');

    const propio = libreta.cursos.find((curso) => curso.asignacionCursoId === 'propio');
    const ajeno = libreta.cursos.find((curso) => curso.asignacionCursoId === 'ajeno');
    expect(propio?.detalleDisponible).toBe(true);
    expect(propio?.bimestres[0].unidades).not.toHaveLength(0);
    expect(ajeno?.detalleDisponible).toBe(true);
    expect(ajeno?.bimestres[0].resultado).toBe('12.00');
  });

  it('el apoderado consulta solo a sus representados', async () => {
    const { service, prisma } = crear();

    const libreta = await service.consultar(usuario('Apoderado'), 'matricula');

    expect(prisma.matricula.findFirst.mock.calls[0][0].where.OR).toEqual([
      { estudiante_id: { in: ['estudiante'] } },
    ]);
    expect(libreta.cursos.every((curso) => curso.detalleDisponible)).toBe(true);
  });

  it('sin vínculo con el estudiante responde 404 y no filtra datos', async () => {
    const { service, prisma } = crear(null);
    prisma.apoderado.findFirst.mockResolvedValue(null);

    await expect(service.consultar(usuario('Apoderado'), 'otra')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.matricula.findFirst.mock.calls[0][0].where.id).toEqual({ in: [] });
    expect(prisma.entregable.findMany).not.toHaveBeenCalled();
  });

  it('sin régimen de evaluación informa la observación sin inventar resultados', async () => {
    const { service } = crear({
      ...matricula,
      anio_escolar: { ...matricula.anio_escolar, configuracion_evaluacion: null },
    });

    const libreta = await service.consultar(usuario('Director'), 'matricula');

    expect(libreta.cursos).toEqual([]);
    expect(libreta.observaciones[0]).toContain('régimen de evaluación');
  });

  it('solo resuelve exoneraciones si la matrícula tiene alguna autorizada', async () => {
    const { service, exoneraciones } = crear();

    await service.consultar(usuario('Director'), 'matricula');

    expect(exoneraciones.verificarCoberturasPorLote).not.toHaveBeenCalled();
  });
});
