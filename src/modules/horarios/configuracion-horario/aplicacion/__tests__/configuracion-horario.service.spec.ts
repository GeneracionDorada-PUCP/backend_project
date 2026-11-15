import { ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  FranjaGenerada,
  ParametrosHorario,
} from '../../dominio/tipos/configuracion-horario.types.js';
import { CodigoErrorConfiguracion } from '../../dominio/errores/codigo-error-configuracion.js';
import { ErrorConfiguracion } from '../../dominio/errores/error-configuracion.js';
import type {
  AnioConfigurable,
  JornadaGuardada,
} from '../../dominio/tipos/jornada-configurada.types.js';
import { RepositorioConfiguracionHorario } from '../../dominio/puertos/repositorio-configuracion-horario.js';
import { ConfiguracionHorarioService } from '../configuracion-horario.service.js';
import { EstadoAnioEscolar } from '../../../armado-horarios/dominio/modelo/estado-anio-escolar.js';
import { MotivoBloqueoJornada } from '../../dominio/modelo/motivo-bloqueo-jornada.js';

const ANIO_ID = '9d2c4f10-3b7a-4e58-a1c6-0f8e7d6b5a49';

const PARAMETROS: ParametrosHorario = {
  horaInicio: '08:00',
  duracionHoraMin: 45,
  cantidadHoras: 4,
  recesos: [{ despuesDeHora: 2, duracionMin: 30 }],
};

function jornadaGuardada(cambios: Partial<JornadaGuardada> = {}): JornadaGuardada {
  return {
    anio: 2027,
    estadoAnio: EstadoAnioEscolar.POR_ABRIR,
    fechaInicioClases: '2027-03-15',
    horaInicio: '08:00',
    duracionHoraMin: 45,
    cantidadHoras: 4,
    recesos: [{ despuesDeHora: 2, duracionMin: 30 }],
    franjas: [
      { id: 'f1', orden: 1, horaInicio: '08:00', horaFin: '08:45' },
      { id: 'f2', orden: 2, horaInicio: '08:45', horaFin: '09:30' },
      { id: 'f3', orden: 3, horaInicio: '10:00', horaFin: '10:45' },
      { id: 'f4', orden: 4, horaInicio: '10:45', horaFin: '11:30' },
    ],
    horariosArmados: 0,
    ...cambios,
  };
}

/** Repositorio en memoria que registra lo que recibe y aplica la regla sobre un año configurable. */
class RepositorioFalso extends RepositorioConfiguracionHorario {
  guardada: JornadaGuardada | null = null;
  anio: AnioConfigurable = { estado: EstadoAnioEscolar.POR_ABRIR, fechaInicio: '2027-03-15' };
  error: Error | null = null;
  franjasRecibidas: readonly FranjaGenerada[] = [];

  obtener(): Promise<JornadaGuardada | null> {
    return Promise.resolve(this.guardada);
  }

  guardar(
    _anioEscolarId: string,
    parametros: ParametrosHorario,
    franjas: readonly FranjaGenerada[],
    verificarEditable: (anio: AnioConfigurable) => void,
  ): Promise<JornadaGuardada> {
    this.franjasRecibidas = franjas;
    verificarEditable(this.anio);
    if (this.error) {
      return Promise.reject(this.error);
    }
    this.guardada = jornadaGuardada({
      estadoAnio: this.anio.estado,
      fechaInicioClases: this.anio.fechaInicio,
      duracionHoraMin: parametros.duracionHoraMin,
      cantidadHoras: parametros.cantidadHoras,
    });
    return Promise.resolve(this.guardada);
  }
}

function respuestaDe(error: unknown): { codigo?: string; message: string } {
  return (error as HttpException).getResponse() as { codigo?: string; message: string };
}

describe('ConfiguracionHorarioService', () => {
  let repositorio: RepositorioFalso;
  let servicio: ConfiguracionHorarioService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-20T15:00:00Z'));
    repositorio = new RepositorioFalso();
    servicio = new ConfiguracionHorarioService(repositorio);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('consultar', () => {
    it('responde 404 con el código JORNADA_NO_CONFIGURADA si el año no tiene jornada', async () => {
      const error = await servicio.consultar(ANIO_ID).catch((fallo: unknown) => fallo);

      expect(error).toBeInstanceOf(NotFoundException);
      expect(respuestaDe(error).codigo).toBe(CodigoErrorConfiguracion.JORNADA_NO_CONFIGURADA);
    });

    it('devuelve la jornada editable con la hora de fin de la última franja', async () => {
      repositorio.guardada = jornadaGuardada();

      const jornada = await servicio.consultar(ANIO_ID);

      expect(jornada).toMatchObject({
        anioEscolarId: ANIO_ID,
        anio: 2027,
        horaFin: '11:30',
        editable: true,
        motivoBloqueo: null,
        fechaInicioClases: '2027-03-15',
        horariosArmados: 0,
      });
      expect(jornada.franjas).toHaveLength(4);
    });

    it('marca la jornada como no editable cuando las clases ya iniciaron', async () => {
      repositorio.guardada = jornadaGuardada({
        estadoAnio: EstadoAnioEscolar.ACTIVO,
        fechaInicioClases: '2026-03-16',
      });

      const jornada = await servicio.consultar(ANIO_ID);

      expect(jornada.editable).toBe(false);
      expect(jornada.motivoBloqueo).toBe(MotivoBloqueoJornada.CLASES_INICIADAS);
    });

    it('marca la jornada como no editable cuando el año está cerrado', async () => {
      repositorio.guardada = jornadaGuardada({ estadoAnio: EstadoAnioEscolar.CERRADO });

      const jornada = await servicio.consultar(ANIO_ID);

      expect(jornada.editable).toBe(false);
      expect(jornada.motivoBloqueo).toBe(MotivoBloqueoJornada.ANIO_CERRADO);
    });

    it('usa la hora de inicio como hora de fin si aún no hay franjas', async () => {
      repositorio.guardada = jornadaGuardada({ franjas: [] });

      const jornada = await servicio.consultar(ANIO_ID);

      expect(jornada.horaFin).toBe('08:00');
    });
  });

  describe('guardar', () => {
    it('genera las franjas y se las entrega al repositorio', async () => {
      const jornada = await servicio.guardar(ANIO_ID, PARAMETROS);

      expect(
        repositorio.franjasRecibidas.map(({ orden, horaInicio, horaFin }) => [
          orden,
          horaInicio,
          horaFin,
        ]),
      ).toEqual([
        [1, '08:00', '08:45'],
        [2, '08:45', '09:30'],
        [3, '10:00', '10:45'],
        [4, '10:45', '11:30'],
      ]);
      expect(jornada.anioEscolarId).toBe(ANIO_ID);
      expect(jornada.editable).toBe(true);
    });

    it('rechaza con 400 una jornada inválida sin llegar al repositorio', async () => {
      const guardar = vi.spyOn(repositorio, 'guardar');

      const error = await servicio
        .guardar(ANIO_ID, { ...PARAMETROS, cantidadHoras: 0 })
        .catch((fallo: unknown) => fallo);

      expect((error as HttpException).getStatus()).toBe(400);
      expect(respuestaDe(error).codigo).toBe(CodigoErrorConfiguracion.JORNADA_INVALIDA);
      expect(guardar).not.toHaveBeenCalled();
    });

    it('rechaza con 409 CLASES_INICIADAS si las clases del año ya iniciaron', async () => {
      repositorio.anio = { estado: EstadoAnioEscolar.ACTIVO, fechaInicio: '2026-03-16' };

      const error = await servicio.guardar(ANIO_ID, PARAMETROS).catch((fallo: unknown) => fallo);

      expect(error).toBeInstanceOf(ConflictException);
      expect(respuestaDe(error)).toMatchObject({
        codigo: CodigoErrorConfiguracion.CLASES_INICIADAS,
        message:
          'Las clases de este año iniciaron el 2026-03-16; la jornada ya no se puede modificar.',
      });
    });

    it('rechaza con 409 ANIO_CERRADO si el año está cerrado', async () => {
      repositorio.anio = { estado: EstadoAnioEscolar.CERRADO, fechaInicio: '2027-03-15' };

      const error = await servicio.guardar(ANIO_ID, PARAMETROS).catch((fallo: unknown) => fallo);

      expect(respuestaDe(error).codigo).toBe(CodigoErrorConfiguracion.ANIO_CERRADO);
    });

    it('traduce a 409 FRANJA_EN_USO el error que lanza el repositorio', async () => {
      repositorio.error = ErrorConfiguracion.franjaEnUso(3, 8);

      const error = await servicio.guardar(ANIO_ID, PARAMETROS).catch((fallo: unknown) => fallo);

      expect(error).toBeInstanceOf(ConflictException);
      expect(respuestaDe(error)).toMatchObject({
        codigo: CodigoErrorConfiguracion.FRANJA_EN_USO,
        message:
          'No se puede reducir la cantidad de horas pedagógicas: 3 horarios ya usan la hora 8.',
      });
    });

    it('traduce a 404 el año inexistente', async () => {
      repositorio.error = ErrorConfiguracion.anioNoEncontrado();

      const error = await servicio.guardar(ANIO_ID, PARAMETROS).catch((fallo: unknown) => fallo);

      expect(error).toBeInstanceOf(NotFoundException);
    });

    it('deja pasar sin cambios un error inesperado', async () => {
      const inesperado = new Error('falló la conexión');
      repositorio.error = inesperado;

      await expect(servicio.guardar(ANIO_ID, PARAMETROS)).rejects.toBe(inesperado);
    });
  });
});
