import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAsistenciaService } from '../contexto-asistencia.service.js';
import { ConsultaAsistenciaService } from '../consulta-asistencia.service.js';
import {
  ALUMNOS,
  ANIO_ESCOLAR,
  capturar,
  codigoDe,
  CUENTA_ID,
  HOY,
  LUNES_15_UTC,
  RepositorioEnMemoria,
  SECCION,
  SeccionTutorEnMemoria,
} from './dobles-memoria.doble-spec.js';

describe('ConsultaAsistenciaService', () => {
  let repositorio: RepositorioEnMemoria;
  let servicio: ConsultaAsistenciaService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(LUNES_15_UTC);
    repositorio = new RepositorioEnMemoria();
    servicio = new ConsultaAsistenciaService(
      new ContextoAsistenciaService(repositorio, new SeccionTutorEnMemoria(repositorio)),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('consultar', () => {
    it('lanza 403 si la cuenta no tutorea ninguna sección', async () => {
      repositorio.seccion = null;

      const error = await capturar(servicio.consultar(CUENTA_ID));

      expect(error.getStatus()).toBe(403);
      expect(codigoDe(error)).toBe('SIN_SECCION_TUTOR');
    });

    it('lanza 403 TUTOR_INACTIVO si el docente tutor está inactivo, con un mensaje que lo dice', async () => {
      repositorio.seccion = { ...SECCION, tutorActivo: false };

      const error = await capturar(servicio.consultar(CUENTA_ID));

      expect(error.getStatus()).toBe(403);
      expect(codigoDe(error)).toBe('TUTOR_INACTIVO');
      expect(error.message).toContain('inactivo');
    });

    it('hoy sin registro es editable y muestra a los alumnos sin registro', async () => {
      const dia = await servicio.consultar(CUENTA_ID);

      expect(dia).toEqual({
        seccion: SECCION,
        fecha: HOY,
        tipoDia: 'HOY',
        anioEscolar: ANIO_ESCOLAR,
        registroExiste: false,
        editable: true,
        alumnos: ALUMNOS.map((a) => ({ ...a, registro: null })),
      });
      expect(repositorio.llamadas).toMatchObject({ seccion: 1, alumnos: 1, registros: 1 });
    });

    it('hoy con registro lo muestra por alumno', async () => {
      repositorio.registros = [
        { matriculaId: 'm1', estado: 'TARDANZA', observacion: 'Bus' },
        { matriculaId: 'm2', estado: 'PRESENTE', observacion: null },
      ];

      const dia = await servicio.consultar(CUENTA_ID, HOY);

      expect(dia.registroExiste).toBe(true);
      expect(dia.alumnos.map((a) => a.registro)).toEqual([
        { estado: 'TARDANZA', observacion: 'Bus' },
        { estado: 'PRESENTE', observacion: null },
        null,
      ]);
    });

    it('un día pasado con registro no es editable', async () => {
      repositorio.registros = [{ matriculaId: 'm1', estado: 'AUSENTE', observacion: null }];
      repositorio.fechaDeRegistros = '2026-10-23';

      const dia = await servicio.consultar(CUENTA_ID, '2026-10-23');

      expect(dia.tipoDia).toBe('PASADO');
      expect(dia.editable).toBe(false);
      expect(dia.registroExiste).toBe(true);
      expect(dia.alumnos[0].registro).toEqual({ estado: 'AUSENTE', observacion: null });
    });

    it.each([
      ['un sábado', '2026-10-24', 'SIN_CLASES'],
      ['un día futuro', '2026-10-27', 'FUTURO'],
      ['un día anterior al inicio del año', '2026-02-27', 'FUERA_DEL_ANIO'],
      ['un sábado anterior al inicio del año', '2026-02-28', 'FUERA_DEL_ANIO'],
      ['un día posterior al fin del año', '2026-12-21', 'FUERA_DEL_ANIO'],
      ['un día de otro año', '2027-03-15', 'FUERA_DEL_ANIO'],
    ])('%s no trae alumnos ni consulta alumnos ni registros', async (_nombre, fecha, tipoDia) => {
      const dia = await servicio.consultar(CUENTA_ID, fecha);

      expect(dia).toEqual({
        seccion: SECCION,
        fecha,
        tipoDia,
        anioEscolar: ANIO_ESCOLAR,
        registroExiste: false,
        editable: false,
        alumnos: [],
      });
      expect(repositorio.llamadas).toMatchObject({ seccion: 1, alumnos: 0, registros: 0 });
    });

    it('el límite exacto del año escolar (primer y último día) todavía se consulta', async () => {
      repositorio.seccion = { ...SECCION, anioInicio: '2026-03-02', anioFin: '2026-10-23' };

      const primero = await servicio.consultar(CUENTA_ID, '2026-03-02');
      const ultimo = await servicio.consultar(CUENTA_ID, '2026-10-23');

      expect(primero.tipoDia).toBe('PASADO');
      expect(ultimo.tipoDia).toBe('PASADO');
    });

    it('fuera del año consulta solo la sección: ni alumnos ni registros', async () => {
      await servicio.consultar(CUENTA_ID, '2026-12-21');

      expect(repositorio.llamadas).toMatchObject({ seccion: 1, alumnos: 0, registros: 0 });
    });

    it('hoy fuera del año se responde FUERA_DEL_ANIO aunque se omita la fecha', async () => {
      vi.setSystemTime(new Date('2027-01-11T15:00:00Z'));

      const dia = await servicio.consultar(CUENTA_ID);

      expect(dia).toMatchObject({
        fecha: '2027-01-11',
        tipoDia: 'FUERA_DEL_ANIO',
        editable: false,
        registroExiste: false,
        alumnos: [],
      });
    });

    it.each(['basura', '2026-02-30', '26-10-2026', '2026-10-26T10:00'])(
      'rechaza con 400 la fecha inválida %s',
      async (fecha) => {
        const error = await capturar(servicio.consultar(CUENTA_ID, fecha));

        expect(error.getStatus()).toBe(400);
        expect(codigoDe(error)).toBe('FECHA_INVALIDA');
      },
    );
  });
});
