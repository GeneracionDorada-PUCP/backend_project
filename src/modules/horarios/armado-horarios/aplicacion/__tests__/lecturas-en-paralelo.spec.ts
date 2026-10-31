import { describe, expect, it, vi } from 'vitest';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import type { DocenteResumen } from '../../dominio/tipos/consultas.types.js';
import type { OcupacionDocente } from '../../dominio/tipos/horario.types.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';

const AHORA = new Date('2026-10-18T10:00:00Z');

const DOCENTE_UNO: DocenteResumen = { id: 'd1', nombre: 'Uno', disponible: true };
const DOCENTE_DOS: DocenteResumen = { id: 'd2', nombre: 'Dos', disponible: true };

/** Una lectura que no termina hasta que la prueba lo decide. */
function lecturaPendiente<T>(valor: T, liberadores: Array<() => void>): Promise<T> {
  return new Promise<T>((resolver) => liberadores.push(() => resolver(valor)));
}

/** Escenario con la sección s1 ya armada por completo (Matemática y Comunicación). */
async function escenarioConHorarioCompleto() {
  const escenario = crearEscenario();
  await escenario.armado.crearBorrador('s1');
  await escenario.armado.colocarClase('s1', {
    componenteId: 'mat',
    docenteId: 'd1',
    dia: DiaSemana.LUNES,
    franjaIds: ['f1', 'f2'],
  });
  await escenario.armado.colocarClase('s1', {
    componenteId: 'com',
    docenteId: 'd2',
    dia: DiaSemana.MARTES,
    franjaIds: ['f1'],
  });
  return escenario;
}

describe('Lecturas independientes de las operaciones de horario, a la vez', () => {
  it('colocar una clase pide la habilitación del docente y su ocupación sin esperar una a la otra', async () => {
    const { armado, docentes, ocupacion } = crearEscenario();
    await armado.crearBorrador('s1');
    const liberadores: Array<() => void> = [];
    const habilitados = vi
      .spyOn(docentes, 'habilitadosPara')
      .mockImplementation(() => lecturaPendiente<DocenteResumen[]>([DOCENTE_UNO], liberadores));
    const ocupacionPedida = vi
      .spyOn(ocupacion, 'deDocentes')
      .mockImplementation(() => lecturaPendiente<OcupacionDocente[]>([], liberadores));

    const colocacion = armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.LUNES,
      franjaIds: ['f1', 'f2'],
    });
    await vi.waitFor(() => {
      expect(habilitados).toHaveBeenCalledTimes(1);
      expect(ocupacionPedida).toHaveBeenCalledTimes(1);
    });
    liberadores.forEach((liberar) => liberar());

    await expect(colocacion).resolves.toBeDefined();
  });

  it('reasignar el docente pide la habilitación y la ocupación sin esperar una a la otra', async () => {
    const { armado, docentes, ocupacion } = await escenarioConHorarioCompleto();
    const liberadores: Array<() => void> = [];
    const habilitados = vi
      .spyOn(docentes, 'habilitadosPara')
      .mockImplementation(() => lecturaPendiente<DocenteResumen[]>([DOCENTE_DOS], liberadores));
    const ocupacionPedida = vi
      .spyOn(ocupacion, 'deDocentes')
      .mockImplementation(() => lecturaPendiente<OcupacionDocente[]>([], liberadores));

    const cambio = armado.reasignarDocente('s1', 'mat', 'd2');
    await vi.waitFor(() => {
      expect(habilitados).toHaveBeenCalledTimes(1);
      expect(ocupacionPedida).toHaveBeenCalledTimes(1);
    });
    liberadores.forEach((liberar) => liberar());

    await expect(cambio).resolves.toBeDefined();
  });

  it('aprobar pide la ocupación de los docentes y las advertencias sin esperar una a la otra', async () => {
    const { aprobacion, docentes, ocupacion } = await escenarioConHorarioCompleto();
    const liberadores: Array<() => void> = [];
    const ocupacionPedida = vi
      .spyOn(ocupacion, 'deDocentes')
      .mockImplementation(() => lecturaPendiente<OcupacionDocente[]>([], liberadores));
    const resumenes = vi
      .spyOn(docentes, 'resumenes')
      .mockImplementation(() =>
        lecturaPendiente<DocenteResumen[]>([DOCENTE_UNO, DOCENTE_DOS], liberadores),
      );

    const aprobacionEnCurso = aprobacion.aprobar('s1', 'admin1', AHORA);
    await vi.waitFor(() => {
      expect(ocupacionPedida).toHaveBeenCalledTimes(1);
      expect(resumenes).toHaveBeenCalledTimes(1);
    });
    liberadores.forEach((liberar) => liberar());

    await expect(aprobacionEnCurso).resolves.toBeDefined();
  });

  it('colocar una clase con un docente no habilitado sigue rechazando con el mismo mensaje', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');

    await expect(
      armado.colocarClase('s1', {
        componenteId: 'mat',
        docenteId: 'd3',
        dia: DiaSemana.LUNES,
        franjaIds: ['f1', 'f2'],
      }),
    ).rejects.toThrow('El docente no está habilitado para dictar este curso');
  });
});
