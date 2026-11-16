import { ConflictException, HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';
import { CodigoAdvertencia } from '../../dominio/modelo/codigo-advertencia.js';

const AHORA = new Date('2026-10-18T10:00:00Z');

async function armarHorarioCompleto(escenario: ReturnType<typeof crearEscenario>): Promise<void> {
  const { armado } = escenario;
  await armado.crearBorrador('s1');
  await armado.colocarClase('s1', {
    componenteId: 'mat',
    docenteId: 'd1',
    dia: DiaSemana.LUNES,
    franjaIds: ['f1', 'f2'],
  });
  await armado.colocarClase('s1', {
    componenteId: 'com',
    docenteId: 'd2',
    dia: DiaSemana.MARTES,
    franjaIds: ['f1'],
  });
}

async function capturar(promesa: Promise<unknown>): Promise<HttpException> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof HttpException) {
      return error;
    }
    throw error;
  }
  throw new Error('Se esperaba una excepción');
}

describe('AprobacionHorarioService', () => {
  it('aprueba un horario completo y guarda quién y cuándo', async () => {
    const escenario = crearEscenario();
    await armarHorarioCompleto(escenario);

    await escenario.aprobacion.aprobar('s1', 'admin1', AHORA);

    const horario = escenario.horarios.horarios.get('s1');
    expect(horario?.estado).toBe(EstadoHorario.PUBLICADO);
    expect(horario?.aprobadoPorId).toBe('admin1');
    expect(horario?.fechaAprobacion).toEqual(AHORA);
  });

  it('rechaza aprobar un horario incompleto e indica los cursos que faltan', async () => {
    const escenario = crearEscenario();
    await escenario.armado.crearBorrador('s1');

    const error = await capturar(escenario.aprobacion.aprobar('s1', 'admin1', AHORA));

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({ codigo: 'HORARIO_INCOMPLETO' });
    expect(escenario.horarios.horarios.get('s1')?.estado).toBe(EstadoHorario.BORRADOR);
  });

  it('rechaza aprobar si un docente se cruza con otra sección al momento de aprobar', async () => {
    const escenario = crearEscenario();
    await armarHorarioCompleto(escenario);
    escenario.ocupacion.ocupaciones = [
      { docenteId: 'd2', seccionId: 's2', dia: DiaSemana.MARTES, franjaId: 'f1' },
    ];

    const error = await capturar(escenario.aprobacion.aprobar('s1', 'admin1', AHORA));

    expect(error.getResponse()).toMatchObject({ codigo: 'CRUCE' });
  });

  it('rechaza aprobar dos veces', async () => {
    const escenario = crearEscenario();
    await armarHorarioCompleto(escenario);
    await escenario.aprobacion.aprobar('s1', 'admin1', AHORA);

    const error = await capturar(escenario.aprobacion.aprobar('s1', 'admin1', AHORA));

    expect(error.getResponse()).toMatchObject({ codigo: 'ESTADO_INVALIDO' });
  });

  it('reabre un horario aprobado y permite editarlo de nuevo', async () => {
    const escenario = crearEscenario();
    await armarHorarioCompleto(escenario);
    await escenario.aprobacion.aprobar('s1', 'admin1', AHORA);

    await escenario.aprobacion.reabrir('s1');

    const horario = escenario.horarios.horarios.get('s1');
    expect(horario?.estado).toBe(EstadoHorario.BORRADOR);
    expect(horario?.aprobadoPorId).toBeNull();
    await expect(
      escenario.armado.quitarClase('s1', DiaSemana.MARTES, ['f1']),
    ).resolves.toHaveProperty('horario');
  });

  it('rechaza reabrir un horario que está en borrador', async () => {
    const escenario = crearEscenario();
    await escenario.armado.crearBorrador('s1');

    const error = await capturar(escenario.aprobacion.reabrir('s1'));

    expect(error.getResponse()).toMatchObject({ codigo: 'ESTADO_INVALIDO' });
  });
});

describe('AprobacionHorarioService: inconsistencias con la configuración', () => {
  it('no aprueba si un docente del horario dejó de estar disponible', async () => {
    const escenario = crearEscenario();
    await armarHorarioCompleto(escenario);
    escenario.docentes.desactivar('d1');

    const error = await capturar(escenario.aprobacion.aprobar('s1', 'admin1', AHORA));

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({
      codigo: 'HORARIO_INCONSISTENTE',
      detalle: [
        expect.objectContaining({
          codigo: CodigoAdvertencia.DOCENTE_NO_DISPONIBLE,
          docenteId: 'd1',
        }),
      ],
    });
    expect(escenario.horarios.horarios.get('s1')?.estado).toBe(EstadoHorario.BORRADOR);
  });

  it('se puede aprobar después de cambiar el docente no disponible', async () => {
    const escenario = crearEscenario();
    await armarHorarioCompleto(escenario);
    escenario.docentes.desactivar('d1');
    await escenario.armado.reasignarDocente('s1', 'mat', 'd2');

    await escenario.aprobacion.aprobar('s1', 'admin1', AHORA);

    expect(escenario.horarios.horarios.get('s1')?.estado).toBe(EstadoHorario.PUBLICADO);
  });

  it('no aprueba si un curso con clases ya no corresponde al grado', async () => {
    const escenario = crearEscenario();
    await armarHorarioCompleto(escenario);
    escenario.estructura.cursos.set('g1', [
      { componenteId: 'com', nombre: 'Comunicación', horasSemanales: 1 },
    ]);

    const error = await capturar(escenario.aprobacion.aprobar('s1', 'admin1', AHORA));

    expect(error.getResponse()).toMatchObject({
      codigo: 'HORARIO_INCONSISTENTE',
      detalle: [
        expect.objectContaining({
          codigo: CodigoAdvertencia.CURSO_FUERA_DEL_GRADO,
          componenteId: 'mat',
        }),
      ],
    });
  });

  it('un horario aprobado que quedó desactualizado se reabre y se corrige', async () => {
    const escenario = crearEscenario();
    await armarHorarioCompleto(escenario);
    await escenario.aprobacion.aprobar('s1', 'admin1', AHORA);
    escenario.docentes.desactivar('d1');

    await escenario.aprobacion.reabrir('s1');
    await escenario.armado.reasignarDocente('s1', 'mat', 'd2');
    await escenario.aprobacion.aprobar('s1', 'admin1', AHORA);

    expect(escenario.horarios.horarios.get('s1')?.estado).toBe(EstadoHorario.PUBLICADO);
  });
});
