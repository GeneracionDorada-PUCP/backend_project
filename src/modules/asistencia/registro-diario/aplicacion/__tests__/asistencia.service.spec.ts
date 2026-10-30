import { HttpException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorAsistencia } from '../../../compartido/dominio/errores/error-asistencia.js';
import { RepositorioSeccionTutor } from '../../../compartido/dominio/puertos/repositorio-seccion-tutor.js';
import { RepositorioAsistencia } from '../../dominio/puertos/repositorio-asistencia.js';
import type { planificarCorreccion } from '../../dominio/reglas/planificar-correccion.js';
import type {
  AlumnoConfirmado,
  RegistroEntrada,
  RegistroGuardado,
  SeccionDelTutor,
} from '../../dominio/tipos/asistencia.types.js';
import { AsistenciaService } from '../asistencia.service.js';

const CUENTA_ID = 'cuenta-tutor';
const SECCION: SeccionDelTutor = {
  id: 'seccion-1',
  nombre: 'A',
  grado: '3.° de secundaria',
  anioInicio: '2026-03-01',
  anioFin: '2026-12-20',
};
const ANIO_ESCOLAR = { inicio: '2026-03-01', fin: '2026-12-20' };

// Lunes 26 de octubre de 2026, 10:00 en Lima.
const LUNES_15_UTC = new Date('2026-10-26T15:00:00Z');
const HOY = '2026-10-26';

function alumno(matriculaId: string, apellidoPaterno: string): AlumnoConfirmado {
  return {
    matriculaId,
    nombres: 'Ana',
    apellidoPaterno,
    apellidoMaterno: null,
    dni: `DNI-${matriculaId}`,
  };
}

const ALUMNOS = [alumno('m1', 'Alva'), alumno('m2', 'Bravo'), alumno('m3', 'Cueva')];

type Plan = ReturnType<typeof planificarCorreccion>;

/** Entrega la sección del repositorio en memoria, que cuenta cada consulta. */
class SeccionTutorEnMemoria extends RepositorioSeccionTutor {
  constructor(private readonly memoria: RepositorioEnMemoria) {
    super();
  }

  buscarSeccionDelTutor(): Promise<SeccionDelTutor | null> {
    return this.memoria.buscarSeccionDelTutor();
  }
}

/** Repositorio en memoria que cuenta las llamadas y guarda lo que recibe. */
class RepositorioEnMemoria extends RepositorioAsistencia {
  seccion: SeccionDelTutor | null = SECCION;
  alumnos: AlumnoConfirmado[] = [...ALUMNOS];
  registros: RegistroGuardado[] = [];
  /** Fecha a la que pertenecen `registros`; para cualquier otra fecha no hay registros. */
  fechaDeRegistros = HOY;
  errorAlCrear: Error | null = null;

  llamadas = { seccion: 0, alumnos: 0, registros: 0, crear: 0, corregir: 0 };
  creados: RegistroEntrada[] = [];
  planes: Plan[] = [];

  buscarSeccionDelTutor(): Promise<SeccionDelTutor | null> {
    this.llamadas.seccion++;
    return Promise.resolve(this.seccion);
  }

  listarAlumnosConfirmados(): Promise<AlumnoConfirmado[]> {
    this.llamadas.alumnos++;
    return Promise.resolve(this.alumnos);
  }

  listarRegistros(_seccionId: string, fecha: string): Promise<RegistroGuardado[]> {
    this.llamadas.registros++;
    return Promise.resolve(fecha === this.fechaDeRegistros ? this.registros : []);
  }

  crearRegistros(_fecha: string, registros: readonly RegistroEntrada[]): Promise<void> {
    this.llamadas.crear++;
    if (this.errorAlCrear) {
      return Promise.reject(this.errorAlCrear);
    }
    this.creados = [...registros];
    return Promise.resolve();
  }

  corregirRegistros(_fecha: string, plan: Plan): Promise<void> {
    this.llamadas.corregir++;
    this.planes.push(plan);
    return Promise.resolve();
  }
}

async function capturar(promesa: Promise<unknown>): Promise<HttpException> {
  try {
    await promesa;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Se esperaba una excepción');
}

function codigoDe(excepcion: HttpException): unknown {
  return (excepcion.getResponse() as { codigo: string }).codigo;
}

describe('AsistenciaService', () => {
  let repositorio: RepositorioEnMemoria;
  let servicio: AsistenciaService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(LUNES_15_UTC);
    repositorio = new RepositorioEnMemoria();
    servicio = new AsistenciaService(repositorio, new SeccionTutorEnMemoria(repositorio));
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
