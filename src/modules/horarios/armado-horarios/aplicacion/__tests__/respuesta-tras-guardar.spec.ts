import { describe, expect, it, vi } from 'vitest';
import type { ContextoHorario } from '../contexto-horario.service.js';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';

const AHORA = new Date('2026-10-18T10:00:00Z');

type Escenario = ReturnType<typeof crearEscenario>;

/** Escenario con la sección s1 armada por completo (Matemática con d1 y Comunicación con d2). */
async function escenarioConHorarioCompleto(): Promise<Escenario> {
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

/** Cuenta las lecturas de sección, jornada, horario y cursos que se hagan desde ahora. */
function vigilarLecturasDelContexto(escenario: Escenario) {
  return [
    vi.spyOn(escenario.estructura, 'obtenerSeccion'),
    vi.spyOn(escenario.jornadas, 'obtenerPorAnio'),
    vi.spyOn(escenario.horarios, 'buscarPorSeccion'),
    vi.spyOn(escenario.estructura, 'cursosDelGrado'),
  ];
}

/** Cada operación que guarda el horario, con lo que hay que hacer antes para que sea posible. */
const OPERACIONES: ReadonlyArray<[string, (e: Escenario) => Promise<ContextoHorario>]> = [
  [
    'colocar una clase',
    async (e) => {
      await e.armado.quitarClase('s1', DiaSemana.LUNES, ['f2']);
      return e.armado.colocarClase('s1', {
        componenteId: 'mat',
        docenteId: 'd1',
        dia: DiaSemana.MIERCOLES,
        franjaIds: ['f1'],
      });
    },
  ],
  ['quitar una clase', (e) => e.armado.quitarClase('s1', DiaSemana.LUNES, ['f2'])],
  ['reasignar el docente', (e) => e.armado.reasignarDocente('s1', 'mat', 'd2')],
  ['aprobar el horario', (e) => e.aprobacion.aprobar('s1', 'admin1', AHORA)],
  [
    'reabrir el horario',
    async (e) => {
      await e.aprobacion.aprobar('s1', 'admin1', AHORA);
      return e.aprobacion.reabrir('s1');
    },
  ],
];

describe('La respuesta tras guardar se arma con lo que ya se leyó', () => {
  it.each(OPERACIONES)(
    'tras %s la vista es la misma que daría una lectura nueva',
    async (_n, operar) => {
      const escenario = await escenarioConHorarioCompleto();
      const contexto = await operar(escenario);

      const vista = await escenario.consulta.vistaDe(contexto);

      expect(vista).toEqual(await escenario.consulta.obtenerMatriz('s1'));
    },
  );

  it.each(OPERACIONES)(
    'tras %s no vuelve a leer sección, jornada, horario ni cursos',
    async (_n, operar) => {
      const escenario = await escenarioConHorarioCompleto();
      const contexto = await operar(escenario);
      const lecturas = vigilarLecturasDelContexto(escenario);

      await escenario.consulta.vistaDe(contexto);

      for (const lectura of lecturas) {
        expect(lectura).not.toHaveBeenCalled();
      }
    },
  );

  it('tras aprobar, la vista trae el estado, quién aprobó y cuándo', async () => {
    const escenario = await escenarioConHorarioCompleto();

    const vista = await escenario.consulta.vistaDe(
      await escenario.aprobacion.aprobar('s1', 'admin1', AHORA),
    );

    expect(vista).toMatchObject({
      estado: EstadoHorario.PUBLICADO,
      aprobadoPorId: 'admin1',
      fechaAprobacion: AHORA,
      completo: true,
    });
  });

  it('tras reabrir, la vista vuelve a borrador y sin aprobador', async () => {
    const escenario = await escenarioConHorarioCompleto();
    await escenario.aprobacion.aprobar('s1', 'admin1', AHORA);

    const vista = await escenario.consulta.vistaDe(await escenario.aprobacion.reabrir('s1'));

    expect(vista).toMatchObject({
      estado: EstadoHorario.BORRADOR,
      aprobadoPorId: null,
      fechaAprobacion: null,
    });
  });

  it('la lista de docentes solo incluye a quienes tienen alguna clase', async () => {
    const escenario = await escenarioConHorarioCompleto();

    // Comunicación (d2) queda sin clases: el curso se libera por completo.
    const vista = await escenario.consulta.vistaDe(
      await escenario.armado.quitarClase('s1', DiaSemana.MARTES, ['f1']),
    );

    expect(vista.docentes.map((docente) => docente.id)).toEqual(['d1']);
  });
});
