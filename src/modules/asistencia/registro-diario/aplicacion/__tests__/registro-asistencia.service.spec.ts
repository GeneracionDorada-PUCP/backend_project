import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorAsistencia } from '../../../compartido/dominio/errores/error-asistencia.js';
import type { RegistroEntrada } from '../../dominio/tipos/asistencia.types.js';
import { ContextoAsistenciaService } from '../contexto-asistencia.service.js';
import { RegistroAsistenciaService } from '../registro-asistencia.service.js';
import {
  ANIO_ESCOLAR,
  capturar,
  codigoDe,
  CUENTA_ID,
  HOY,
  LUNES_15_UTC,
  RepositorioEnMemoria,
  SeccionTutorEnMemoria,
} from './dobles-memoria.doble-spec.js';

describe('RegistroAsistenciaService', () => {
  let repositorio: RepositorioEnMemoria;
  let servicio: RegistroAsistenciaService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(LUNES_15_UTC);
    repositorio = new RepositorioEnMemoria();
    servicio = new RegistroAsistenciaService(
      new ContextoAsistenciaService(repositorio, new SeccionTutorEnMemoria(repositorio)),
      repositorio,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('registrarHoy', () => {
    const ENTRADA: RegistroEntrada[] = [
      { matriculaId: 'm1', estado: 'PRESENTE' },
      { matriculaId: 'm2', estado: 'TARDANZA', observacion: ' Llegó tarde ' },
      { matriculaId: 'm3', estado: 'AUSENTE', observacion: '  ' },
    ];

    it('crea los registros y devuelve el día sin volver a leer', async () => {
      const dia = await servicio.registrarHoy(CUENTA_ID, ENTRADA);

      expect(repositorio.creados).toEqual([
        { matriculaId: 'm1', estado: 'PRESENTE', observacion: null },
        { matriculaId: 'm2', estado: 'TARDANZA', observacion: 'Llegó tarde' },
        { matriculaId: 'm3', estado: 'AUSENTE', observacion: null },
      ]);
      expect(dia).toMatchObject({
        fecha: HOY,
        tipoDia: 'HOY',
        anioEscolar: ANIO_ESCOLAR,
        registroExiste: true,
        editable: true,
      });
      expect(dia.alumnos.map((a) => a.registro)).toEqual([
        { estado: 'PRESENTE', observacion: null },
        { estado: 'TARDANZA', observacion: 'Llegó tarde' },
        { estado: 'AUSENTE', observacion: null },
      ]);
      expect(repositorio.llamadas).toEqual({
        seccion: 1,
        alumnos: 1,
        registros: 1,
        crear: 1,
        corregir: 0,
      });
    });

    it('lanza 403 si no tiene sección', async () => {
      repositorio.seccion = null;

      const error = await capturar(servicio.registrarHoy(CUENTA_ID, ENTRADA));

      expect(error.getStatus()).toBe(403);
    });

    it('en sábado lanza SIN_CLASES_HOY y no lee ni escribe', async () => {
      vi.setSystemTime(new Date('2026-10-24T15:00:00Z'));

      const error = await capturar(servicio.registrarHoy(CUENTA_ID, ENTRADA));

      expect(error.getStatus()).toBe(400);
      expect(codigoDe(error)).toBe('SIN_CLASES_HOY');
      expect(repositorio.llamadas).toMatchObject({ alumnos: 0, registros: 0, crear: 0 });
    });

    it('hoy fuera del año lanza FUERA_DEL_ANIO con las fechas y no lee ni escribe', async () => {
      vi.setSystemTime(new Date('2027-01-11T15:00:00Z'));

      const error = await capturar(servicio.registrarHoy(CUENTA_ID, ENTRADA));

      expect(error.getStatus()).toBe(400);
      expect(codigoDe(error)).toBe('FUERA_DEL_ANIO');
      expect(error.getResponse()).toMatchObject({
        message:
          'Hoy está fuera del año escolar (del 01/03/2026 al 20/12/2026); no se puede registrar asistencia.',
        detalle: { inicio: '2026-03-01', fin: '2026-12-20' },
      });
      expect(repositorio.llamadas).toMatchObject({ alumnos: 0, registros: 0, crear: 0 });
    });

    it('fuera del año y en fin de semana gana FUERA_DEL_ANIO', async () => {
      vi.setSystemTime(new Date('2026-02-28T15:00:00Z')); // sábado anterior al inicio

      const error = await capturar(servicio.registrarHoy(CUENTA_ID, ENTRADA));

      expect(codigoDe(error)).toBe('FUERA_DEL_ANIO');
    });

    it('fuera del año sin sección gana SIN_SECCION_TUTOR', async () => {
      vi.setSystemTime(new Date('2027-01-11T15:00:00Z'));
      repositorio.seccion = null;

      const error = await capturar(servicio.registrarHoy(CUENTA_ID, ENTRADA));

      expect(error.getStatus()).toBe(403);
      expect(codigoDe(error)).toBe('SIN_SECCION_TUTOR');
    });

    it('con un registro ya existente lanza 409 sin escribir', async () => {
      repositorio.registros = [{ matriculaId: 'm1', estado: 'PRESENTE', observacion: null }];

      const error = await capturar(servicio.registrarHoy(CUENTA_ID, ENTRADA));

      expect(error.getStatus()).toBe(409);
      expect(codigoDe(error)).toBe('REGISTRO_YA_EXISTE');
      expect(repositorio.llamadas.crear).toBe(0);
    });

    it('si falta un alumno lanza ALUMNOS_INCOMPLETOS sin escribir', async () => {
      const error = await capturar(servicio.registrarHoy(CUENTA_ID, ENTRADA.slice(0, 2)));

      expect(error.getStatus()).toBe(400);
      expect(codigoDe(error)).toBe('ALUMNOS_INCOMPLETOS');
      expect((error.getResponse() as { detalle: unknown }).detalle).toEqual({
        faltan: ['m3'],
        sobran: [],
      });
      expect(repositorio.llamadas.crear).toBe(0);
    });

    it('si la sección no tiene alumnos lanza SECCION_SIN_ALUMNOS', async () => {
      repositorio.alumnos = [];

      const error = await capturar(servicio.registrarHoy(CUENTA_ID, []));

      expect(error.getStatus()).toBe(400);
      expect(codigoDe(error)).toBe('SECCION_SIN_ALUMNOS');
    });

    it('un duplicado simultáneo detectado por el repositorio sale como 409', async () => {
      repositorio.errorAlCrear = ErrorAsistencia.registroYaExiste();

      const error = await capturar(servicio.registrarHoy(CUENTA_ID, ENTRADA));

      expect(error.getStatus()).toBe(409);
      expect(codigoDe(error)).toBe('REGISTRO_YA_EXISTE');
    });

    it('deja pasar sin traducir un error inesperado del repositorio', async () => {
      const inesperado = new Error('conexión caída');
      repositorio.errorAlCrear = inesperado;

      await expect(servicio.registrarHoy(CUENTA_ID, ENTRADA)).rejects.toBe(inesperado);
    });
  });

  describe('corregirHoy', () => {
    beforeEach(() => {
      repositorio.registros = [
        { matriculaId: 'm1', estado: 'PRESENTE', observacion: null },
        { matriculaId: 'm2', estado: 'TARDANZA', observacion: 'Bus' },
        { matriculaId: 'm3', estado: 'AUSENTE', observacion: null },
      ];
    });

    it('cambiar un estado actualiza solo esa fila y devuelve el día sin releer', async () => {
      const dia = await servicio.corregirHoy(CUENTA_ID, [{ matriculaId: 'm1', estado: 'AUSENTE' }]);

      expect(repositorio.planes).toEqual([
        { crear: [], actualizar: [{ matriculaId: 'm1', estado: 'AUSENTE' }] },
      ]);
      expect(dia.alumnos.map((a) => a.registro)).toEqual([
        { estado: 'AUSENTE', observacion: null },
        { estado: 'TARDANZA', observacion: 'Bus' },
        { estado: 'AUSENTE', observacion: null },
      ]);
      expect(dia).toMatchObject({
        tipoDia: 'HOY',
        anioEscolar: ANIO_ESCOLAR,
        registroExiste: true,
        editable: true,
      });
      expect(repositorio.llamadas).toEqual({
        seccion: 1,
        alumnos: 1,
        registros: 1,
        crear: 0,
        corregir: 1,
      });
    });

    it('lanza 403 si no tiene sección', async () => {
      repositorio.seccion = null;

      const error = await capturar(servicio.corregirHoy(CUENTA_ID, []));

      expect(error.getStatus()).toBe(403);
    });

    it('en sábado lanza SIN_CLASES_HOY', async () => {
      vi.setSystemTime(new Date('2026-10-24T15:00:00Z'));

      const error = await capturar(
        servicio.corregirHoy(CUENTA_ID, [{ matriculaId: 'm1', estado: 'AUSENTE' }]),
      );

      expect(codigoDe(error)).toBe('SIN_CLASES_HOY');
    });

    it('hoy fuera del año lanza FUERA_DEL_ANIO y no lee ni escribe', async () => {
      vi.setSystemTime(new Date('2027-01-11T15:00:00Z'));

      const error = await capturar(
        servicio.corregirHoy(CUENTA_ID, [{ matriculaId: 'm1', estado: 'AUSENTE' }]),
      );

      expect(error.getStatus()).toBe(400);
      expect(codigoDe(error)).toBe('FUERA_DEL_ANIO');
      expect(repositorio.llamadas).toMatchObject({ alumnos: 0, registros: 0, corregir: 0 });
    });

    it('fuera del año y en fin de semana gana FUERA_DEL_ANIO', async () => {
      vi.setSystemTime(new Date('2026-12-26T15:00:00Z')); // sábado posterior al fin

      const error = await capturar(servicio.corregirHoy(CUENTA_ID, []));

      expect(codigoDe(error)).toBe('FUERA_DEL_ANIO');
    });

    it('fuera del año sin sección gana SIN_SECCION_TUTOR', async () => {
      vi.setSystemTime(new Date('2027-01-11T15:00:00Z'));
      repositorio.seccion = null;

      const error = await capturar(servicio.corregirHoy(CUENTA_ID, []));

      expect(codigoDe(error)).toBe('SIN_SECCION_TUTOR');
    });

    it('sin registro de hoy lanza REGISTRO_NO_EXISTE', async () => {
      repositorio.registros = [];

      const error = await capturar(
        servicio.corregirHoy(CUENTA_ID, [{ matriculaId: 'm1', estado: 'AUSENTE' }]),
      );

      expect(error.getStatus()).toBe(409);
      expect(codigoDe(error)).toBe('REGISTRO_NO_EXISTE');
      expect(repositorio.llamadas.corregir).toBe(0);
    });

    it('a medianoche de Lima el registro de ayer deja de ser corregible', async () => {
      vi.setSystemTime(new Date('2026-10-27T05:00:00Z'));

      const error = await capturar(
        servicio.corregirHoy(CUENTA_ID, [{ matriculaId: 'm1', estado: 'AUSENTE' }]),
      );

      expect(codigoDe(error)).toBe('REGISTRO_NO_EXISTE');
    });

    it('agrega a un alumno confirmado después de guardar', async () => {
      repositorio.registros = repositorio.registros.slice(0, 2);

      const dia = await servicio.corregirHoy(CUENTA_ID, [
        { matriculaId: 'm3', estado: 'PRESENTE', observacion: ' Nuevo ' },
      ]);

      expect(repositorio.planes).toEqual([
        {
          crear: [{ matriculaId: 'm3', estado: 'PRESENTE', observacion: 'Nuevo' }],
          actualizar: [],
        },
      ]);
      expect(dia.alumnos[2].registro).toEqual({ estado: 'PRESENTE', observacion: 'Nuevo' });
    });

    it('normaliza las observaciones antes de guardarlas', async () => {
      const dia = await servicio.corregirHoy(CUENTA_ID, [
        { matriculaId: 'm2', observacion: '  ' },
        { matriculaId: 'm1', observacion: ' Llegó tarde ' },
      ]);

      expect(repositorio.planes[0].actualizar).toEqual([
        { matriculaId: 'm2', observacion: null },
        { matriculaId: 'm1', observacion: 'Llegó tarde' },
      ]);
      expect(dia.alumnos[0].registro?.observacion).toBe('Llegó tarde');
      expect(dia.alumnos[1].registro?.observacion).toBeNull();
    });

    it('rechaza una matrícula ajena a la sección', async () => {
      const error = await capturar(
        servicio.corregirHoy(CUENTA_ID, [{ matriculaId: 'otra', estado: 'AUSENTE' }]),
      );

      expect(error.getStatus()).toBe(400);
      expect(codigoDe(error)).toBe('MATRICULA_AJENA');
    });

    it('rechaza una matrícula repetida en los cambios antes de planificar', async () => {
      const error = await capturar(
        servicio.corregirHoy(CUENTA_ID, [
          { matriculaId: 'm1', estado: 'AUSENTE' },
          { matriculaId: 'm2', estado: 'AUSENTE' },
          { matriculaId: 'm1', estado: 'TARDANZA' },
        ]),
      );

      expect(error.getStatus()).toBe(400);
      expect(codigoDe(error)).toBe('ALUMNOS_INCOMPLETOS');
      expect((error.getResponse() as { detalle: unknown }).detalle).toEqual({
        faltan: [],
        sobran: ['m1'],
      });
      expect(repositorio.llamadas.corregir).toBe(0);
    });

    it('si no cambia nada no escribe', async () => {
      const dia = await servicio.corregirHoy(CUENTA_ID, [
        { matriculaId: 'm1', estado: 'PRESENTE' },
      ]);

      expect(repositorio.llamadas.corregir).toBe(0);
      expect(dia.alumnos[0].registro).toEqual({ estado: 'PRESENTE', observacion: null });
    });
  });
});
