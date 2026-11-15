import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import type { FilaFranja } from '../../dominio/tipos/matriz.types.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';
import { CodigoAdvertencia } from '../../dominio/modelo/codigo-advertencia.js';
import { EstadoCurso } from '../../dominio/modelo/estado-curso.js';
import { TipoCelda } from '../../dominio/modelo/tipo-celda.js';
import { TipoCruce } from '../../dominio/modelo/tipo-cruce.js';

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
      ['mat', EstadoCurso.COMPLETO],
      ['com', EstadoCurso.INCOMPLETO],
    ]);
    expect(vista.docentes).toEqual([{ id: 'd1', nombre: 'Docente Uno', disponible: true }]);
    const primeraFila = vista.matriz?.filas[0] as FilaFranja;
    expect(primeraFila.celdas[DiaSemana.LUNES]).toMatchObject({ tipo: TipoCelda.INICIO, alto: 2 });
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
      { tipo: TipoCruce.SECCION, dia: DiaSemana.LUNES, franjaId: 'f1' },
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

describe('ConsultaHorarioService: curso que se quedó sin clases', () => {
  async function conClaseLiberada() {
    const escenario = crearEscenario();
    await escenario.armado.crearBorrador('s1');
    await escenario.armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.LUNES,
      franjaIds: ['f1'],
    });
    await escenario.armado.quitarClase('s1', DiaSemana.LUNES, ['f1']);
    return escenario;
  }

  it('la disponibilidad ofrece de nuevo a todos los habilitados', async () => {
    const { consulta } = await conClaseLiberada();

    const vista = await consulta.consultarDisponibilidad('s1', 'mat', DiaSemana.MARTES, ['f1']);

    expect(vista.docenteFijoId).toBeNull();
    expect(vista.docentes.map((d) => d.docente.id)).toEqual(['d1', 'd2']);
  });

  it('los docentes de curso no marcan a ninguno como actual', async () => {
    const { consulta } = await conClaseLiberada();

    const vista = await consulta.consultarDocentesDeCurso('s1', 'mat');

    expect(vista.docenteActualId).toBeNull();
  });

  it('el avance del curso no muestra docente', async () => {
    const { consulta } = await conClaseLiberada();

    const vista = await consulta.obtenerMatriz('s1');

    expect(vista.cursos.find((c) => c.componenteId === 'mat')?.docenteId).toBeNull();
  });

  it('se puede colocar una clase con otro docente y queda fijo ese', async () => {
    const { armado, consulta } = await conClaseLiberada();

    await armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd2',
      dia: DiaSemana.MARTES,
      franjaIds: ['f1'],
    });

    const vista = await consulta.consultarDisponibilidad('s1', 'mat', DiaSemana.MIERCOLES, ['f1']);
    expect(vista.docenteFijoId).toBe('d2');
    expect(vista.docentes.map((d) => d.docente.id)).toEqual(['d2']);
  });
});

describe('ConsultaHorarioService: advertencias', () => {
  async function conClasesDeMatematica() {
    const escenario = crearEscenario();
    await escenario.armado.crearBorrador('s1');
    await escenario.armado.colocarClase('s1', {
      componenteId: 'mat',
      docenteId: 'd1',
      dia: DiaSemana.LUNES,
      franjaIds: ['f1', 'f2'],
    });
    return escenario;
  }

  it('no hay advertencias cuando el horario está al día', async () => {
    const { consulta } = await conClasesDeMatematica();

    expect((await consulta.obtenerMatriz('s1')).advertencias).toEqual([]);
  });

  it('un horario que no existe no tiene advertencias', async () => {
    const { consulta } = crearEscenario();

    expect((await consulta.obtenerMatriz('s1')).advertencias).toEqual([]);
  });

  it('avisa cuando el docente del curso dejó de estar disponible', async () => {
    const { consulta, docentes } = await conClasesDeMatematica();
    docentes.desactivar('d1');

    const vista = await consulta.obtenerMatriz('s1');

    expect(vista.advertencias).toEqual([
      expect.objectContaining({
        codigo: CodigoAdvertencia.DOCENTE_NO_DISPONIBLE,
        componenteId: 'mat',
        docenteId: 'd1',
      }),
    ]);
    expect(vista.advertencias[0]?.mensaje).toContain('Docente Uno');
    expect(vista.docentes).toEqual([expect.objectContaining({ id: 'd1', disponible: false })]);
  });

  it('avisa cuando un curso con clases ya no es del grado, con su nombre', async () => {
    const { consulta, estructura } = await conClasesDeMatematica();
    estructura.cursos.set('g1', [
      { componenteId: 'com', nombre: 'Comunicación', horasSemanales: 1 },
    ]);
    estructura.nombresExtra.set('mat', 'Matemática');

    const vista = await consulta.obtenerMatriz('s1');

    expect(vista.advertencias).toEqual([
      expect.objectContaining({
        codigo: CodigoAdvertencia.CURSO_FUERA_DEL_GRADO,
        componenteId: 'mat',
      }),
    ]);
    expect(vista.advertencias[0]?.mensaje).toContain('Matemática');
  });

  it('avisa cuando se redujeron las horas de un curso y el horario tiene más', async () => {
    const { consulta, estructura } = await conClasesDeMatematica();
    estructura.cursos.set('g1', [
      { componenteId: 'mat', nombre: 'Matemática', horasSemanales: 1 },
      { componenteId: 'com', nombre: 'Comunicación', horasSemanales: 1 },
    ]);

    const vista = await consulta.obtenerMatriz('s1');

    expect(vista.advertencias).toEqual([
      expect.objectContaining({ codigo: CodigoAdvertencia.HORAS_MODIFICADAS, componenteId: 'mat' }),
    ]);
  });

  it('un horario aprobado avisa si después cambiaron las horas de un curso', async () => {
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
    await escenario.aprobacion.aprobar('s1', 'admin1');
    escenario.estructura.cursos.set('g1', [
      { componenteId: 'mat', nombre: 'Matemática', horasSemanales: 3 },
      { componenteId: 'com', nombre: 'Comunicación', horasSemanales: 1 },
    ]);

    const vista = await escenario.consulta.obtenerMatriz('s1');

    expect(vista.estado).toBe(EstadoHorario.PUBLICADO);
    expect(vista.advertencias.map((a) => [a.codigo, a.componenteId])).toEqual([
      [CodigoAdvertencia.HORAS_MODIFICADAS, 'mat'],
    ]);
  });
});

describe('ConsultaHorarioService: el curso debe ser del grado', () => {
  it('la disponibilidad rechaza un curso que no es del grado', async () => {
    const { armado, consulta } = crearEscenario();
    await armado.crearBorrador('s1');

    await expect(
      consulta.consultarDisponibilidad('s1', 'ajeno', DiaSemana.LUNES, ['f1']),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('los docentes de curso rechazan un curso que no es del grado', async () => {
    const { armado, consulta } = crearEscenario();
    await armado.crearBorrador('s1');

    await expect(consulta.consultarDocentesDeCurso('s1', 'ajeno')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
