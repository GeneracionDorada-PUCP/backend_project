/**
 * @description Pruebas del caso de uso «Mi horario» del docente: toma al docente de la cuenta, elige el
 * año, arma su semana con lo aprobado y avisa si el cambio es reciente.
 */
import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DiaSemana } from '../../../armado-horarios/dominio/modelo/dia-semana.js';
import { Jornada } from '../../../armado-horarios/dominio/modelo/jornada.js';
import type { ConsultaJornada } from '../../../armado-horarios/dominio/puertos/consulta-jornada.js';
import type {
  AnioConClases,
  ClasesAprobadas,
  ConsultaMiHorario,
} from '../../dominio/puertos/consulta-mi-horario.js';
import { MiHorarioService, VENTANA_CAMBIO_RECIENTE_DIAS } from '../mi-horario.service.js';
import { EstadoAnioEscolar } from '../../../armado-horarios/dominio/modelo/estado-anio-escolar.js';
import { TipoCelda } from '../../../armado-horarios/dominio/modelo/tipo-celda.js';
import { TipoFila } from '../../../armado-horarios/dominio/modelo/tipo-fila.js';

const AHORA = new Date('2026-11-15T15:00:00Z');
const DIA_MS = 24 * 60 * 60 * 1000;

const JORNADA = new Jornada([
  { id: 'f1', orden: 1, horaInicio: '08:00', horaFin: '08:45' },
  { id: 'f2', orden: 2, horaInicio: '08:45', horaFin: '09:30' },
]);

const ANIO_2025: AnioConClases = { id: 'a25', anio: 2025, activo: EstadoAnioEscolar.CERRADO };
const ANIO_2026: AnioConClases = { id: 'a26', anio: 2026, activo: EstadoAnioEscolar.ACTIVO };
const ANIO_2027: AnioConClases = { id: 'a27', anio: 2027, activo: EstadoAnioEscolar.POR_ABRIR };
const ANIO_2028: AnioConClases = { id: 'a28', anio: 2028, activo: EstadoAnioEscolar.POR_ABRIR };

function clasesAprobadas(fecha: Date | null = new Date(AHORA.getTime() - 30 * DIA_MS)) {
  return {
    clases: [
      {
        seccionId: 's1',
        componenteId: 'c1',
        bloques: [
          { dia: DiaSemana.LUNES, franjaId: 'f1' },
          { dia: DiaSemana.LUNES, franjaId: 'f2' },
        ],
      },
    ],
    cursos: [{ componenteId: 'c1', nombre: 'Matemática' }],
    secciones: [{ id: 's1', nombre: 'A', gradoNombre: '3.° de secundaria' }],
    fechaUltimaAprobacion: fecha,
  } satisfies ClasesAprobadas;
}

interface Opciones {
  docenteId?: string | null;
  docenteActivo?: boolean;
  anios?: AnioConClases[];
  clases?: ClasesAprobadas;
  jornada?: Jornada | null;
}

function crear(opciones: Opciones = {}) {
  const consulta = {
    docenteDeLaCuenta: vi
      .fn()
      .mockResolvedValue(
        opciones.docenteId === null
          ? null
          : { id: opciones.docenteId ?? 'doc-1', activo: opciones.docenteActivo ?? true },
      ),
    aniosConClasesAprobadas: vi.fn().mockResolvedValue(opciones.anios ?? [ANIO_2026]),
    clasesAprobadas: vi.fn().mockResolvedValue(opciones.clases ?? clasesAprobadas()),
  };
  const jornadas = {
    obtenerPorAnio: vi
      .fn()
      .mockResolvedValue(opciones.jornada === undefined ? JORNADA : opciones.jornada),
  };
  const servicio = new MiHorarioService(
    consulta as unknown as ConsultaMiHorario,
    jornadas as unknown as ConsultaJornada,
  );
  return { servicio, consulta, jornadas };
}

describe('MiHorarioService', () => {
  it('una cuenta sin registro de docente recibe un 404 claro', async () => {
    const { servicio } = crear({ docenteId: null });

    await expect(servicio.obtener('cuenta-1')).rejects.toThrow(NotFoundException);
    await expect(servicio.obtener('cuenta-1')).rejects.toThrow(
      'No se encontró un registro de docente para su cuenta',
    );
  });

  it('un docente sin clases aprobadas recibe una vista vacía con su mensaje', async () => {
    const { servicio, consulta } = crear({ anios: [] });

    const vista = await servicio.obtener('cuenta-1', undefined, AHORA);

    expect(vista).toMatchObject({
      anioEscolarId: null,
      anio: null,
      anios: [],
      matriz: null,
      cursos: [],
      secciones: [],
      cambioReciente: false,
      docenteActivo: true,
      mensaje: 'Aún no tiene clases con horario aprobado',
    });
    expect(consulta.clasesAprobadas).not.toHaveBeenCalled();
  });

  it('arma la semana con las clases aprobadas del año y entrega cursos y secciones', async () => {
    const { servicio } = crear();

    const vista = await servicio.obtener('cuenta-1', undefined, AHORA);

    expect(vista.anioEscolarId).toBe('a26');
    expect(vista.anio).toBe(2026);
    expect(vista.mensaje).toBeNull();
    expect(vista.cursos).toEqual([{ componenteId: 'c1', nombre: 'Matemática' }]);
    expect(vista.secciones).toEqual([{ id: 's1', nombre: 'A', gradoNombre: '3.° de secundaria' }]);
    const fila = vista.matriz?.filas[0];
    expect(fila?.tipo === TipoFila.FRANJA && fila.celdas.LUNES).toMatchObject({
      tipo: TipoCelda.INICIO,
      seccionId: 's1',
      alto: 2,
    });
  });

  it('el año por defecto es el activo', async () => {
    const { servicio } = crear({ anios: [ANIO_2025, ANIO_2026, ANIO_2027] });

    expect((await servicio.obtener('cuenta-1', undefined, AHORA)).anioEscolarId).toBe('a26');
  });

  it('sin año activo elige el por abrir más reciente', async () => {
    const { servicio } = crear({ anios: [ANIO_2025, ANIO_2027, ANIO_2028] });

    expect((await servicio.obtener('cuenta-1', undefined, AHORA)).anioEscolarId).toBe('a28');
  });

  it('sin activo ni por abrir elige el año más reciente', async () => {
    const { servicio } = crear({
      anios: [ANIO_2025, { id: 'a24', anio: 2024, activo: EstadoAnioEscolar.CERRADO }],
    });

    expect((await servicio.obtener('cuenta-1', undefined, AHORA)).anioEscolarId).toBe('a25');
  });

  it('con un año explícito usa ese año y lista todos los años con clases', async () => {
    const { servicio, consulta } = crear({ anios: [ANIO_2025, ANIO_2026] });

    const vista = await servicio.obtener('cuenta-1', 'a25', AHORA);

    expect(vista.anioEscolarId).toBe('a25');
    expect(vista.anio).toBe(2025);
    expect(vista.anios).toEqual([ANIO_2025, ANIO_2026]);
    expect(consulta.clasesAprobadas).toHaveBeenCalledWith('doc-1', 'a25');
  });

  it('un año en el que no tiene clases aprobadas da la vista vacía de ese año, sin consultar clases', async () => {
    const { servicio, consulta } = crear({ anios: [ANIO_2026] });

    const vista = await servicio.obtener('cuenta-1', 'a-ajeno', AHORA);

    expect(vista).toMatchObject({
      anioEscolarId: 'a-ajeno',
      anio: null,
      matriz: null,
      mensaje: 'Aún no tiene clases con horario aprobado',
    });
    expect(consulta.clasesAprobadas).not.toHaveBeenCalled();
  });

  it('un año sin jornada configurada no falla: vista sin matriz y su mensaje', async () => {
    const { servicio } = crear({ jornada: null });

    const vista = await servicio.obtener('cuenta-1', undefined, AHORA);

    expect(vista.matriz).toBeNull();
    expect(vista.mensaje).toBe('El año escolar aún no tiene la jornada configurada');
  });

  it('las clases se piden siempre con el docente de la cuenta, nunca con otro', async () => {
    const { servicio, consulta } = crear({ docenteId: 'doc-propio' });

    await servicio.obtener('cuenta-propia', 'a26', AHORA);

    expect(consulta.docenteDeLaCuenta).toHaveBeenCalledWith('cuenta-propia');
    expect(consulta.aniosConClasesAprobadas).toHaveBeenCalledWith('doc-propio');
    expect(consulta.clasesAprobadas).toHaveBeenCalledWith('doc-propio', 'a26');
  });

  describe('cambio reciente', () => {
    it('es true con la aprobación a 7 días o menos de ahora', async () => {
      const fecha = new Date(AHORA.getTime() - VENTANA_CAMBIO_RECIENTE_DIAS * DIA_MS);
      const { servicio } = crear({ clases: clasesAprobadas(fecha) });

      const vista = await servicio.obtener('cuenta-1', undefined, AHORA);

      expect(VENTANA_CAMBIO_RECIENTE_DIAS).toBe(7);
      expect(vista.cambioReciente).toBe(true);
      expect(vista.fechaUltimaAprobacion).toEqual(fecha);
    });

    it('es false con la aprobación a más de 7 días', async () => {
      const fecha = new Date(AHORA.getTime() - (VENTANA_CAMBIO_RECIENTE_DIAS * DIA_MS + 1000));
      const { servicio } = crear({ clases: clasesAprobadas(fecha) });

      expect((await servicio.obtener('cuenta-1', undefined, AHORA)).cambioReciente).toBe(false);
    });

    it('es false sin fecha de aprobación', async () => {
      const { servicio } = crear({ clases: clasesAprobadas(null) });

      expect((await servicio.obtener('cuenta-1', undefined, AHORA)).cambioReciente).toBe(false);
    });
  });

  describe('docente inactivo (por ejemplo, de licencia)', () => {
    it('CA-74: sigue viendo su horario como siempre y la vista avisa que su perfil está inactivo', async () => {
      const { servicio } = crear({ docenteActivo: false });

      const vista = await servicio.obtener('cuenta-1');

      expect(vista.docenteActivo).toBe(false);
      expect(vista.matriz).not.toBeNull();
      expect(vista.cursos.length).toBeGreaterThan(0);
    });

    it('CA-74: un docente activo no lleva el aviso', async () => {
      const { servicio } = crear();

      expect((await servicio.obtener('cuenta-1')).docenteActivo).toBe(true);
    });

    it('CA-74: sin clases aprobadas la vista vacía también dice si el docente está inactivo', async () => {
      const { servicio } = crear({ docenteActivo: false, anios: [] });

      const vista = await servicio.obtener('cuenta-1');

      expect(vista.matriz).toBeNull();
      expect(vista.docenteActivo).toBe(false);
    });
  });
});
