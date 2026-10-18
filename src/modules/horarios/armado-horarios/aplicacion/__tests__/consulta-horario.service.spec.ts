import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import type { FilaFranja } from '../../dominio/tipos/matriz.types.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';

describe('ConsultaHorarioService.listarSecciones', () => {
  it('lista las secciones con el estado de su horario, o null si no tienen', async () => {
    const { armado, consulta } = crearEscenario();
    await armado.crearBorrador('s1');

    const secciones = await consulta.listarSecciones('a1');

    expect(secciones.map((s) => [s.seccion.id, s.estadoHorario])).toEqual([
      ['s1', EstadoHorario.BORRADOR],
      ['s2', null],
    ]);
  });

  it('filtra por grado', async () => {
    const { consulta } = crearEscenario();

    expect(await consulta.listarSecciones('a1', 'otro-grado')).toEqual([]);
  });
});

describe('ConsultaHorarioService.obtenerMatriz', () => {
  it('rechaza una sección inexistente', async () => {
    const { consulta } = crearEscenario();

    await expect(consulta.obtenerMatriz('nada')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rechaza si el año no tiene jornada', async () => {
    const { consulta, jornadas } = crearEscenario();
    jornadas.jornadas.clear();

    await expect(consulta.obtenerMatriz('s1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('indica que no existe horario cuando la sección aún no tiene uno', async () => {
    const { consulta } = crearEscenario();

    const vista = await consulta.obtenerMatriz('s1');

    expect(vista).toMatchObject({ existe: false, estado: null, matriz: null, completo: false });
  });

  it('devuelve la matriz, el avance por curso y los nombres de los docentes', async () => {
    const { armado, consulta } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.LUNES,
      franjaIds: ['f1', 'f2'],
    });

    const vista = await consulta.obtenerMatriz('s1');

    expect(vista.existe).toBe(true);
    expect(vista.completo).toBe(false);
    expect(vista.cursos.map((c) => [c.componenteId, c.estado])).toEqual([
      ['mat', 'COMPLETO'],
      ['com', 'INCOMPLETO'],
    ]);
    expect(vista.docentes).toEqual([{ id: 'd1', nombre: 'Docente Uno' }]);
    const primeraFila = vista.matriz?.filas[0] as FilaFranja;
    expect(primeraFila.celdas[DiaSemana.LUNES]).toMatchObject({ tipo: 'INICIO', alto: 2 });
  });

  it('marca el horario como completo cuando todos los cursos cumplen sus horas', async () => {
    const { armado, consulta } = crearEscenario();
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

    expect((await consulta.obtenerMatriz('s1')).completo).toBe(true);
  });
});

describe('ConsultaHorarioService.consultarDisponibilidad', () => {
  it('ofrece los docentes habilitados e indica los que tienen cruce', async () => {
    const { armado, consulta, ocupacion } = crearEscenario();
    await armado.crearBorrador('s1');
    ocupacion.ocupaciones = [
      { docenteId: 'd2', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ];

    const vista = await consulta.consultarDisponibilidad('s1', 'mat', DiaSemana.LUNES, ['f1']);

    expect(vista.docenteFijoId).toBeNull();
    expect(vista.docentes.map((d) => [d.docente.id, d.cruces.length])).toEqual([
      ['d1', 0],
      ['d2', 1],
    ]);
  });

  it('si el curso ya tiene docente en el horario, solo ofrece ese', async () => {
    const { armado, consulta } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.LUNES,
      franjaIds: ['f1'],
    });

    const vista = await consulta.consultarDisponibilidad('s1', 'mat', DiaSemana.MARTES, ['f1']);

    expect(vista.docenteFijoId).toBe('d1');
    expect(vista.docentes.map((d) => d.docente.id)).toEqual(['d1']);
  });

  it('informa las franjas que la sección ya tiene ocupadas', async () => {
    const { armado, consulta } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.LUNES,
      franjaIds: ['f1'],
    });

    const vista = await consulta.consultarDisponibilidad('s1', 'com', DiaSemana.LUNES, [
      'f1',
      'f2',
    ]);

    expect(vista.crucesSeccion).toEqual([
      { tipo: 'SECCION', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ]);
  });
});

describe('ConsultaHorarioService.consultarDocentesDeCurso', () => {
  it('ofrece todos los habilitados aunque el curso ya tenga docente', async () => {
    const { armado, consulta } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.LUNES,
      franjaIds: ['f1'],
    });

    const vista = await consulta.consultarDocentesDeCurso('s1', 'mat');

    expect(vista.docenteActualId).toBe('d1');
    expect(vista.docentes.map((d) => d.docente.id)).toEqual(['d1', 'd2']);
  });

  it('indica los cruces del docente con cualquiera de las clases del curso', async () => {
    const { armado, consulta, ocupacion } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.LUNES,
      franjaIds: ['f1'],
    });
    await armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.MARTES,
      franjaIds: ['f2'],
    });
    ocupacion.ocupaciones = [
      { docenteId: 'd2', seccionId: 's2', dia: DiaSemana.MARTES, franjaId: 'f2' },
    ];

    const vista = await consulta.consultarDocentesDeCurso('s1', 'mat');

    expect(vista.docentes.map((d) => [d.docente.id, d.cruces.length])).toEqual([
      ['d1', 0],
      ['d2', 1],
    ]);
  });

  it('un curso sin clases no tiene docente actual y nadie tiene cruces', async () => {
    const { armado, consulta } = crearEscenario();
    await armado.crearBorrador('s1');

    const vista = await consulta.consultarDocentesDeCurso('s1', 'mat');

    expect(vista.docenteActualId).toBeNull();
    expect(vista.docentes.every((d) => d.cruces.length === 0)).toBe(true);
  });

  it('rechaza una sección que aún no tiene horario', async () => {
    const { consulta } = crearEscenario();

    await expect(consulta.consultarDocentesDeCurso('s1', 'mat')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
