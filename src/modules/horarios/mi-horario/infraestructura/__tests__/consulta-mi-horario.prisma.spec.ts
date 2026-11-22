/**
 * @description Pruebas del adaptador Prisma de «Mi horario»: cada lectura filtra por el docente, solo
 * mira horarios aprobados y devuelve los datos ya mapeados al dominio.
 */
import { describe, expect, it, vi } from 'vitest';
import { ConsultaMiHorarioPrisma } from '../consulta-mi-horario.prisma.js';
import { DiaSemana } from '../../../armado-horarios/dominio/modelo/dia-semana.js';
import { EstadoAnioEscolar } from '../../../armado-horarios/dominio/modelo/estado-anio-escolar.js';
import { EstadoHorario } from '../../../armado-horarios/dominio/modelo/estado-horario.js';

function fila(
  componenteId: string,
  nombreCurso: string,
  seccion: { id: string; nombre: string; grado: string },
  fechaPublicacion: Date | null,
  bloques: Array<{ dia_semana: string; franja_horaria_id: string }>,
) {
  return {
    componente_curricular_id: componenteId,
    docente_componente: { componente_curricular: { nombre: nombreCurso } },
    horario: {
      fecha_publicacion: fechaPublicacion,
      seccion_grado_anio: {
        id: seccion.id,
        nombre: seccion.nombre,
        grado: { nombre: seccion.grado },
      },
    },
    bloque_horario: bloques,
  };
}

function crear(prisma: Record<string, unknown>) {
  return new ConsultaMiHorarioPrisma(prisma as never);
}

describe('ConsultaMiHorarioPrisma', () => {
  describe('docenteDeLaCuenta', () => {
    it('busca el docente de la persona dueña de la cuenta y devuelve su id y si está activo', async () => {
      const findFirst = vi.fn().mockResolvedValue({ id: 'doc-1', activo: false });

      const docente = await crear({ docente: { findFirst } }).docenteDeLaCuenta('cuenta-1');

      expect(docente).toEqual({ id: 'doc-1', activo: false });
      expect(findFirst).toHaveBeenCalledWith({
        where: { persona: { cuenta_usuario: { id: 'cuenta-1' } } },
        select: { id: true, activo: true },
      });
    });

    it('devuelve null si la cuenta no tiene registro de docente', async () => {
      const findFirst = vi.fn().mockResolvedValue(null);

      expect(await crear({ docente: { findFirst } }).docenteDeLaCuenta('cuenta-1')).toBeNull();
    });
  });

  describe('aniosConClasesAprobadas', () => {
    it('solo trae años con clases del docente en horarios PUBLICADO', async () => {
      const findMany = vi.fn().mockResolvedValue([
        { id: 'a26', anio: 2026, activo: EstadoAnioEscolar.ACTIVO },
        { id: 'a25', anio: 2025, activo: EstadoAnioEscolar.CERRADO },
      ]);

      const anios = await crear({ anio_escolar: { findMany } }).aniosConClasesAprobadas('doc-1');

      expect(anios).toEqual([
        { id: 'a26', anio: 2026, activo: EstadoAnioEscolar.ACTIVO },
        { id: 'a25', anio: 2025, activo: EstadoAnioEscolar.CERRADO },
      ]);
      const args = findMany.mock.calls[0]![0] as { where: unknown };
      expect(args.where).toEqual({
        seccion_grado_anio: {
          some: {
            horario: {
              estado: EstadoHorario.PUBLICADO,
              asignacion_curso: { some: { docente_id: 'doc-1' } },
            },
          },
        },
      });
    });
  });

  describe('clasesAprobadas', () => {
    const SECCION_A = { id: 's1', nombre: 'A', grado: '3.° de secundaria' };
    const SECCION_B = { id: 's2', nombre: 'B', grado: '4.° de secundaria' };

    it('filtra por el docente, por horarios PUBLICADO y por el año', async () => {
      const findMany = vi.fn().mockResolvedValue([]);

      await crear({ asignacion_curso: { findMany } }).clasesAprobadas('doc-1', 'a26');

      const args = findMany.mock.calls[0]![0] as { where: unknown };
      expect(args.where).toEqual({
        docente_id: 'doc-1',
        horario: {
          estado: EstadoHorario.PUBLICADO,
          seccion_grado_anio: { anio_escolar_id: 'a26' },
        },
      });
    });

    it('sin clases devuelve todo vacío y sin fecha', async () => {
      const findMany = vi.fn().mockResolvedValue([]);

      const resultado = await crear({ asignacion_curso: { findMany } }).clasesAprobadas(
        'doc-1',
        'a26',
      );

      expect(resultado).toEqual({
        clases: [],
        cursos: [],
        secciones: [],
        fechaUltimaAprobacion: null,
      });
    });

    it('trae el aula base de la sección y el espacio propio de cada hora', async () => {
      const registro = fila('c1', 'Matemática', SECCION_A, null, [
        {
          dia_semana: DiaSemana.LUNES,
          franja_horaria_id: 'f1',
          espacio: { id: 'lab', nombre: 'Laboratorio' },
        } as never,
        { dia_semana: DiaSemana.LUNES, franja_horaria_id: 'f2' },
      ]);
      registro.horario.seccion_grado_anio = {
        ...registro.horario.seccion_grado_anio,
        espacio: { id: 'base', nombre: 'Aula 101' },
      } as never;
      const findMany = vi.fn().mockResolvedValue([registro]);

      const resultado = await crear({ asignacion_curso: { findMany } }).clasesAprobadas(
        'doc-1',
        'a26',
      );

      expect(resultado.clases).toEqual([
        {
          seccionId: 's1',
          componenteId: 'c1',
          aulaBase: { id: 'base', nombre: 'Aula 101' },
          bloques: [
            { dia: DiaSemana.LUNES, franjaId: 'f1', espacio: { id: 'lab', nombre: 'Laboratorio' } },
            { dia: DiaSemana.LUNES, franjaId: 'f2', espacio: null },
          ],
        },
      ]);
    });

    it('mapea clases, cursos y secciones sin repetir, y toma la fecha de aprobación más reciente', async () => {
      const antigua = new Date('2026-11-01T10:00:00Z');
      const reciente = new Date('2026-11-12T10:00:00Z');
      const findMany = vi.fn().mockResolvedValue([
        fila('c1', 'Matemática', SECCION_A, antigua, [
          { dia_semana: DiaSemana.LUNES, franja_horaria_id: 'f1' },
          { dia_semana: DiaSemana.LUNES, franja_horaria_id: 'f2' },
        ]),
        fila('c1', 'Matemática', SECCION_B, reciente, [
          { dia_semana: DiaSemana.MARTES, franja_horaria_id: 'f1' },
        ]),
        fila('c2', 'Álgebra', SECCION_A, antigua, [
          { dia_semana: DiaSemana.JUEVES, franja_horaria_id: 'f3' },
        ]),
      ]);

      const resultado = await crear({ asignacion_curso: { findMany } }).clasesAprobadas(
        'doc-1',
        'a26',
      );

      expect(resultado.clases).toEqual([
        {
          seccionId: 's1',
          componenteId: 'c1',
          aulaBase: null,
          bloques: [
            { dia: DiaSemana.LUNES, franjaId: 'f1', espacio: null },
            { dia: DiaSemana.LUNES, franjaId: 'f2', espacio: null },
          ],
        },
        {
          seccionId: 's2',
          componenteId: 'c1',
          aulaBase: null,
          bloques: [{ dia: DiaSemana.MARTES, franjaId: 'f1', espacio: null }],
        },
        {
          seccionId: 's1',
          componenteId: 'c2',
          aulaBase: null,
          bloques: [{ dia: DiaSemana.JUEVES, franjaId: 'f3', espacio: null }],
        },
      ]);
      expect(resultado.cursos).toEqual([
        { componenteId: 'c1', nombre: 'Matemática' },
        { componenteId: 'c2', nombre: 'Álgebra' },
      ]);
      expect(resultado.secciones).toEqual([
        { id: 's1', nombre: 'A', gradoNombre: '3.° de secundaria' },
        { id: 's2', nombre: 'B', gradoNombre: '4.° de secundaria' },
      ]);
      expect(resultado.fechaUltimaAprobacion).toEqual(reciente);
    });

    it('ignora una asignación sin bloques: no tiene clases que mostrar', async () => {
      const findMany = vi
        .fn()
        .mockResolvedValue([
          fila('c1', 'Matemática', SECCION_A, new Date('2026-11-01T10:00:00Z'), []),
        ]);

      const resultado = await crear({ asignacion_curso: { findMany } }).clasesAprobadas(
        'doc-1',
        'a26',
      );

      expect(resultado.clases).toEqual([]);
      expect(resultado.cursos).toEqual([]);
      expect(resultado.secciones).toEqual([]);
      expect(resultado.fechaUltimaAprobacion).toBeNull();
    });
  });
});
