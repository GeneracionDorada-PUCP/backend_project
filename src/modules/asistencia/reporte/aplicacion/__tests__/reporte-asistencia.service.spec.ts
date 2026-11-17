import { ForbiddenException, BadRequestException, type HttpException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioSeccionTutor } from '../../../compartido/dominio/puertos/repositorio-seccion-tutor.js';
import type {
  AlumnoConfirmado,
  SeccionDelTutor,
} from '../../../compartido/dominio/tipos/asistencia-comun.types.js';
import { RepositorioReporteAsistencia } from '../../dominio/puertos/repositorio-reporte-asistencia.js';
import {
  ID_PERIODO_ANIO,
  type AsistenciaDelPeriodo,
  type PeriodoAcademico,
  type RegistroDetallado,
} from '../../dominio/tipos/reporte.types.js';
import { ReporteAsistenciaService } from '../reporte-asistencia.service.js';

const HOY = '2026-10-29';

const SECCION: SeccionDelTutor = {
  id: 'seccion-1',
  nombre: 'A',
  grado: '3.° de secundaria',
  anioInicio: '2026-03-01',
  anioFin: '2026-12-20',
  tutorActivo: true,
};

const I: PeriodoAcademico = { id: 'p1', orden: 1, inicio: '2026-03-01', fin: '2026-04-30' };
const II: PeriodoAcademico = { id: 'p2', orden: 2, inicio: '2026-05-01', fin: '2026-06-28' };
const IV: PeriodoAcademico = { id: 'p4', orden: 4, inicio: '2026-09-01', fin: '2026-12-18' };
const FUTURO: PeriodoAcademico = { id: 'p5', orden: 5, inicio: '2026-12-21', fin: '2027-01-30' };

function alumno(matriculaId: string): AlumnoConfirmado {
  return {
    matriculaId,
    nombres: matriculaId,
    apellidoPaterno: 'Apellido',
    apellidoMaterno: null,
    dni: matriculaId,
  };
}

function registro(
  matriculaId: string,
  fecha: string,
  estado: RegistroDetallado['estado'],
  motivoJustificacion: string | null = null,
): RegistroDetallado {
  return { matriculaId, fecha, estado, observacion: null, motivoJustificacion };
}

class SeccionTutorEnMemoria extends RepositorioSeccionTutor {
  seccion: SeccionDelTutor | null = SECCION;
  llamadas = 0;

  buscarSeccionDelTutor(): Promise<SeccionDelTutor | null> {
    this.llamadas++;
    return Promise.resolve(this.seccion);
  }
}

class ReporteEnMemoria extends RepositorioReporteAsistencia {
  periodos: PeriodoAcademico[] = [I, II, IV];
  asistencia: AsistenciaDelPeriodo = {
    alumnos: [alumno('m1'), alumno('m2')],
    registros: [
      registro('m1', '2026-10-28', 'PRESENTE'),
      registro('m1', '2026-10-29', 'AUSENTE', 'ENFERMEDAD'),
      registro('m2', '2026-10-29', 'TARDANZA'),
    ],
  };
  llamadas = { periodos: 0, periodo: 0, anio: 0 };
  periodosPedidos: string[] = [];
  /** Orden en que se pidieron las lecturas, para comprobar que no esperan una a la otra. */
  pedidos: string[] = [];
  retraso = false;
  liberar: (() => void) | null = null;

  private esperar(): Promise<void> {
    return this.retraso
      ? new Promise<void>((resolver) => {
          const anterior = this.liberar;
          this.liberar = () => {
            anterior?.();
            resolver();
          };
        })
      : Promise.resolve();
  }

  async listarPeriodosDeLaSeccion(): Promise<PeriodoAcademico[]> {
    this.llamadas.periodos++;
    this.pedidos.push('periodos');
    await this.esperar();
    return this.periodos;
  }

  async leerAsistenciaDelPeriodo(
    _seccionId: string,
    periodoId: string,
  ): Promise<AsistenciaDelPeriodo> {
    this.llamadas.periodo++;
    this.periodosPedidos.push(periodoId);
    this.pedidos.push('periodo');
    await this.esperar();
    return this.asistencia;
  }

  async leerAsistenciaDelAnio(): Promise<AsistenciaDelPeriodo> {
    this.llamadas.anio++;
    this.pedidos.push('anio');
    await this.esperar();
    return this.asistencia;
  }
}

describe('ReporteAsistenciaService', () => {
  let seccionTutor: SeccionTutorEnMemoria;
  let repositorio: ReporteEnMemoria;
  let servicio: ReporteAsistenciaService;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-29T15:00:00-05:00'));
    seccionTutor = new SeccionTutorEnMemoria();
    repositorio = new ReporteEnMemoria();
    servicio = new ReporteAsistenciaService(repositorio, seccionTutor);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('consultar', () => {
    it('un tutor inactivo recibe TUTOR_INACTIVO y no se lee nada más', async () => {
      seccionTutor.seccion = { ...SECCION, tutorActivo: false };

      const error = (await servicio
        .consultar('cuenta-1')
        .catch((e: unknown) => e)) as HttpException;

      expect(error).toBeInstanceOf(ForbiddenException);
      expect(error.getResponse()).toMatchObject({ codigo: 'TUTOR_INACTIVO' });
      expect(repositorio.llamadas).toEqual({ periodos: 0, periodo: 0, anio: 0 });
    });

    it('una cuenta sin sección de tutor recibe SIN_SECCION_TUTOR y no se lee nada más', async () => {
      seccionTutor.seccion = null;

      const error = (await servicio
        .consultar('cuenta-1')
        .catch((e: unknown) => e)) as HttpException;

      expect(error).toBeInstanceOf(ForbiddenException);
      expect(error.getResponse()).toMatchObject({ codigo: 'SIN_SECCION_TUTOR' });
      expect(repositorio.llamadas).toEqual({ periodos: 0, periodo: 0, anio: 0 });
    });

    it('con periodoId pide los periodos y la asistencia a la vez, y calcula hasta hoy', async () => {
      const reporte = await servicio.consultar('cuenta-1', 'p4');

      expect(repositorio.llamadas).toEqual({ periodos: 1, periodo: 1, anio: 0 });
      expect(repositorio.periodosPedidos).toEqual(['p4']);
      expect(reporte.periodo).toEqual({ ...IV, seleccionable: true });
      expect(reporte.fechaCorte).toBe(HOY);
      expect(reporte.seccion).toEqual(SECCION);
      expect(reporte.periodos.map((p) => [p.id, p.seleccionable])).toEqual([
        ['p1', true],
        ['p2', true],
        ['p4', true],
      ]);
      expect(reporte.alumnos.map((a) => [a.matriculaId, a.porcentajeAsistencia])).toEqual([
        ['m1', 50],
        ['m2', 100],
      ]);
      expect(reporte.resumen).toMatchObject({
        totalInasistencias: 1,
        inasistenciasSinJustificar: 0,
        totalTardanzas: 1,
        tardanzasSinJustificar: 1,
        incidencias: 2,
        justificadas: 1,
        porcentajeJustificadas: 50,
      });
    });

    it('pide las dos lecturas sin esperar a que termine una para lanzar la otra', async () => {
      repositorio.retraso = true;

      const promesa = servicio.consultar('cuenta-1', 'p4');
      await vi.waitFor(() => expect(repositorio.pedidos).toEqual(['periodos', 'periodo']));
      repositorio.liberar?.();

      await expect(promesa).resolves.toMatchObject({ periodo: { id: 'p4' } });
    });

    it('un periodo terminado se corta en su último día', async () => {
      const reporte = await servicio.consultar('cuenta-1', 'p1');

      expect(reporte.fechaCorte).toBe('2026-04-30');
      expect(reporte.periodo).toEqual({ ...I, seleccionable: true });
    });

    it('acepta el id del periodo escrito en mayúsculas, como lo admite la base de datos', async () => {
      const reporte = await servicio.consultar('cuenta-1', 'P4');

      expect(reporte.periodo).toEqual({ ...IV, seleccionable: true });
    });

    it('un periodoId que no está en el año da PERIODO_INVALIDO', async () => {
      const error = (await servicio
        .consultar('cuenta-1', 'otro')
        .catch((e: unknown) => e)) as HttpException;

      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.getResponse()).toMatchObject({ codigo: 'PERIODO_INVALIDO' });
    });

    it('un periodo que aún no empezó da PERIODO_SIN_INICIAR', async () => {
      repositorio.periodos = [I, II, IV, FUTURO];

      const error = (await servicio
        .consultar('cuenta-1', 'p5')
        .catch((e: unknown) => e)) as HttpException;

      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.getResponse()).toMatchObject({ codigo: 'PERIODO_SIN_INICIAR' });
    });

    it('los periodos futuros llegan marcados como no seleccionables', async () => {
      repositorio.periodos = [I, II, IV, FUTURO];

      const reporte = await servicio.consultar('cuenta-1', 'p4');

      expect(reporte.periodos.map((p) => [p.id, p.seleccionable])).toEqual([
        ['p1', true],
        ['p2', true],
        ['p4', true],
        ['p5', false],
      ]);
    });

    it('con periodoId anio usa todo el año: lectura del año, periodo sintético y corte en hoy', async () => {
      const reporte = await servicio.consultar('cuenta-1', ID_PERIODO_ANIO);

      expect(repositorio.llamadas).toEqual({ periodos: 1, periodo: 0, anio: 1 });
      expect(reporte.periodo).toEqual({
        id: ID_PERIODO_ANIO,
        orden: 0,
        inicio: '2026-03-01',
        fin: '2026-12-18',
        seleccionable: true,
      });
      expect(reporte.fechaCorte).toBe(HOY);
      expect(reporte.periodos.map((p) => p.id)).toEqual(['p1', 'p2', 'p4']);
    });

    it('anio pide los periodos y la asistencia del año a la vez', async () => {
      repositorio.retraso = true;

      const promesa = servicio.consultar('cuenta-1', ID_PERIODO_ANIO);
      await vi.waitFor(() => expect(repositorio.pedidos).toEqual(['periodos', 'anio']));
      repositorio.liberar?.();

      await expect(promesa).resolves.toMatchObject({ periodo: { id: ID_PERIODO_ANIO } });
    });

    it('anio cuando ningún bimestre ha empezado da PERIODO_SIN_INICIAR', async () => {
      repositorio.periodos = [FUTURO];

      const error = (await servicio
        .consultar('cuenta-1', ID_PERIODO_ANIO)
        .catch((e: unknown) => e)) as HttpException;

      expect(error.getResponse()).toMatchObject({
        codigo: 'PERIODO_SIN_INICIAR',
        message: 'Todavía no empezó ningún periodo del año escolar.',
      });
    });

    it('sin periodoId lee primero los periodos y luego el que contiene hoy', async () => {
      const reporte = await servicio.consultar('cuenta-1');

      expect(repositorio.pedidos).toEqual(['periodos', 'periodo']);
      expect(repositorio.periodosPedidos).toEqual(['p4']);
      expect(reporte.periodo?.id).toBe('p4');
    });

    it('entre dos bimestres usa el último que terminó', async () => {
      vi.setSystemTime(new Date('2026-06-30T12:00:00-05:00'));

      const reporte = await servicio.consultar('cuenta-1');

      expect(repositorio.periodosPedidos).toEqual(['p2']);
      expect(reporte.fechaCorte).toBe('2026-06-28');
    });

    it('sin ningún periodo que haya empezado devuelve el reporte vacío y no lee asistencia', async () => {
      repositorio.periodos = [FUTURO];

      const reporte = await servicio.consultar('cuenta-1');

      expect(reporte.periodo).toBeNull();
      expect(reporte.fechaCorte).toBeNull();
      expect(reporte.alumnos).toEqual([]);
      expect(reporte.periodos).toEqual([{ ...FUTURO, seleccionable: false }]);
      expect(reporte.resumen.porcentajeJustificadas).toBeNull();
      expect(repositorio.llamadas.periodo).toBe(0);
      expect(repositorio.llamadas.anio).toBe(0);
    });

    it('una sección sin alumnos confirmados da el resumen en ceros', async () => {
      repositorio.asistencia = { alumnos: [], registros: [] };

      const reporte = await servicio.consultar('cuenta-1', 'p4');

      expect(reporte.alumnos).toEqual([]);
      expect(reporte.resumen).toEqual({
        totalInasistencias: 0,
        inasistenciasSinJustificar: 0,
        totalTardanzas: 0,
        tardanzasSinJustificar: 0,
        incidencias: 0,
        justificadas: 0,
        porcentajeJustificadas: null,
      });
    });

    it('alumnos sin registros en el periodo quedan con porcentaje nulo, sin error', async () => {
      repositorio.asistencia = { alumnos: [alumno('m1')], registros: [] };

      const reporte = await servicio.consultar('cuenta-1', 'p4');

      expect(reporte.alumnos).toHaveLength(1);
      expect(reporte.alumnos[0].porcentajeAsistencia).toBeNull();
    });
  });

  describe('prepararExcel', () => {
    it('devuelve el mismo reporte que consultar y un detalle por alumno', async () => {
      const esperado = await servicio.consultar('cuenta-1', 'p4');

      const { reporte, detalle } = await servicio.prepararExcel('cuenta-1', 'p4');

      expect(reporte).toEqual(esperado);
      expect(detalle.map((d) => d.alumno.matriculaId)).toEqual(['m1', 'm2']);
      expect(detalle[0].filas.map((f) => f.fecha)).toEqual(['2026-10-28', '2026-10-29']);
      expect(detalle[1].filas[0].estado).toBeNull();
    });

    it('sin ningún periodo que haya empezado no hay nada que exportar: PERIODO_SIN_INICIAR', async () => {
      repositorio.periodos = [FUTURO];

      const error = (await servicio
        .prepararExcel('cuenta-1')
        .catch((e: unknown) => e)) as HttpException;

      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.getResponse()).toMatchObject({
        codigo: 'PERIODO_SIN_INICIAR',
        message: 'Todavía no empezó ningún periodo del año escolar.',
      });
    });

    it('los errores del dominio salen traducidos', async () => {
      const error = (await servicio
        .prepararExcel('cuenta-1', 'otro')
        .catch((e: unknown) => e)) as HttpException;

      expect(error).toBeInstanceOf(BadRequestException);
    });
  });
});
