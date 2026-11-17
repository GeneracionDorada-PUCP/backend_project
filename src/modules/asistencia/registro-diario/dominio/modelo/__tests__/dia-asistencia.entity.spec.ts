import { describe, expect, it } from 'vitest';
import { CodigoErrorAsistencia } from '../../../../compartido/dominio/errores/codigo-error-asistencia.js';
import { ErrorAsistencia } from '../../../../compartido/dominio/errores/error-asistencia.js';
import type {
  AlumnoConfirmado,
  RegistroEntrada,
  RegistroGuardado,
  SeccionDelTutor,
} from '../../tipos/asistencia.types.js';
import { DiaAsistencia } from '../dia-asistencia.entity.js';

// Lunes 26 de octubre de 2026.
const HOY = '2026-10-26';

const SECCION: SeccionDelTutor = {
  id: 'seccion-1',
  nombre: 'A',
  grado: '3.° de secundaria',
  anioInicio: '2026-03-01',
  anioFin: '2026-12-20',
  tutorActivo: true,
};

// El primer y el último día de este año caen en día lectivo (lunes y viernes).
const SECCION_CON_LIMITES_LECTIVOS: SeccionDelTutor = {
  ...SECCION,
  anioInicio: '2026-03-02',
  anioFin: '2026-12-18',
};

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

function registro(
  matriculaId: string,
  estado: RegistroGuardado['estado'],
  observacion: string | null = null,
): RegistroGuardado {
  return { matriculaId, estado, observacion };
}

/** Ejecuta la acción y devuelve el `ErrorAsistencia` que lanza; falla si no lanza nada. */
function errorDe(accion: () => unknown): ErrorAsistencia {
  try {
    accion();
  } catch (error) {
    if (error instanceof ErrorAsistencia) {
      return error;
    }
    throw error;
  }
  throw new Error('Se esperaba un ErrorAsistencia');
}

describe('DiaAsistencia: apertura y clasificación del día', () => {
  it.each([
    ['hoy', '2026-10-26', 'HOY'],
    ['un día lectivo pasado', '2026-10-23', 'PASADO'],
    ['un día lectivo futuro', '2026-10-27', 'FUTURO'],
    ['un sábado', '2026-10-24', 'SIN_CLASES'],
    ['un domingo', '2026-10-25', 'SIN_CLASES'],
    ['una fecha posterior al año', '2027-01-05', 'FUERA_DEL_ANIO'],
    ['una fecha anterior al año', '2026-02-10', 'FUERA_DEL_ANIO'],
  ])('clasifica %s frente a hoy y al año', (_nombre, fecha, esperado) => {
    expect(DiaAsistencia.abrir(SECCION, fecha, HOY).tipoDia).toBe(esperado);
  });

  it('el primer día del año, si es lectivo, ya cuenta como parte del año', () => {
    expect(DiaAsistencia.abrir(SECCION_CON_LIMITES_LECTIVOS, '2026-03-02', HOY).tipoDia).toBe(
      'PASADO',
    );
    expect(DiaAsistencia.abrir(SECCION_CON_LIMITES_LECTIVOS, '2026-03-01', HOY).tipoDia).toBe(
      'FUERA_DEL_ANIO',
    );
  });

  it('el último día del año, si es lectivo, todavía admite registrar hoy', () => {
    expect(
      DiaAsistencia.abrir(SECCION_CON_LIMITES_LECTIVOS, '2026-12-18', '2026-12-18').tipoDia,
    ).toBe('HOY');
    expect(
      DiaAsistencia.abrir(SECCION_CON_LIMITES_LECTIVOS, '2026-12-19', '2026-12-18').tipoDia,
    ).toBe('FUERA_DEL_ANIO');
  });

  it.each([
    ['HOY', '2026-10-26', true],
    ['PASADO', '2026-10-23', true],
    ['FUTURO', '2026-10-27', false],
    ['SIN_CLASES', '2026-10-24', false],
    ['FUERA_DEL_ANIO', '2027-01-05', false],
  ])(
    'en %s tieneDatos es %s: solo hoy y los días pasados tienen qué leer',
    (_tipo, fecha, esperado) => {
      expect(DiaAsistencia.abrir(SECCION, fecha, HOY).tieneDatos).toBe(esperado);
    },
  );
});

describe('DiaAsistencia: vista del día', () => {
  it('sin datos cargados la vista trae la sección, la fecha y el año, sin alumnos ni registros', () => {
    const vista = DiaAsistencia.abrir(SECCION, '2026-10-24', HOY).aVista();

    expect(vista).toEqual({
      seccion: SECCION,
      fecha: '2026-10-24',
      tipoDia: 'SIN_CLASES',
      anioEscolar: { inicio: '2026-03-01', fin: '2026-12-20' },
      editable: false,
      registroExiste: false,
      alumnos: [],
    });
  });

  it('solo hoy es editable', () => {
    expect(DiaAsistencia.abrir(SECCION, HOY, HOY).aVista().editable).toBe(true);
    expect(DiaAsistencia.abrir(SECCION, '2026-10-23', HOY).aVista().editable).toBe(false);
  });

  it('con datos cargados cada alumno trae su registro o null, en el orden recibido', () => {
    const dia = DiaAsistencia.abrir(SECCION, HOY, HOY);
    dia.cargar(ALUMNOS, [registro('m2', 'TARDANZA', 'Llegó tarde')]);

    const vista = dia.aVista();

    expect(vista.registroExiste).toBe(true);
    expect(vista.alumnos.map((a) => [a.matriculaId, a.registro])).toEqual([
      ['m1', null],
      ['m2', { estado: 'TARDANZA', observacion: 'Llegó tarde' }],
      ['m3', null],
    ]);
  });

  it('un día sin registros guardados muestra a todos los alumnos con registro null', () => {
    const dia = DiaAsistencia.abrir(SECCION, HOY, HOY);
    dia.cargar(ALUMNOS, []);

    const vista = dia.aVista();

    expect(vista.registroExiste).toBe(false);
    expect(vista.alumnos.every((a) => a.registro === null)).toBe(true);
    expect(vista.alumnos).toHaveLength(3);
  });

  it('un registro de una matrícula que ya no está confirmada cuenta como registro del día pero no aparece entre los alumnos', () => {
    const dia = DiaAsistencia.abrir(SECCION, HOY, HOY);
    dia.cargar(ALUMNOS, [registro('m-anulada', 'AUSENTE')]);

    const vista = dia.aVista();

    expect(vista.registroExiste).toBe(true);
    expect(vista.alumnos.map((a) => a.matriculaId)).toEqual(['m1', 'm2', 'm3']);
    expect(vista.alumnos.every((a) => a.registro === null)).toBe(true);
  });
});

describe('DiaAsistencia: exigir que se pueda escribir', () => {
  it('hoy fuera del año lanza FUERA_DEL_ANIO con las fechas del año', () => {
    const dia = DiaAsistencia.abrir(SECCION, '2027-01-05', '2027-01-05');

    const error = errorDe(() => dia.exigirEscritura());

    expect(error.codigo).toBe(CodigoErrorAsistencia.FUERA_DEL_ANIO);
    expect(error.detalle).toEqual({ inicio: '2026-03-01', fin: '2026-12-20' });
  });

  it('hoy en fin de semana, dentro del año, lanza SIN_CLASES_HOY', () => {
    const dia = DiaAsistencia.abrir(SECCION, '2026-10-24', '2026-10-24');

    expect(errorDe(() => dia.exigirEscritura()).codigo).toBe(CodigoErrorAsistencia.SIN_CLASES_HOY);
  });

  it('fuera del año y en fin de semana gana FUERA_DEL_ANIO', () => {
    // Sábado 9 de enero de 2027, ya fuera del año escolar.
    const dia = DiaAsistencia.abrir(SECCION, '2027-01-09', '2027-01-09');

    expect(errorDe(() => dia.exigirEscritura()).codigo).toBe(CodigoErrorAsistencia.FUERA_DEL_ANIO);
  });

  it('hoy dentro del año y en día lectivo no lanza', () => {
    const dia = DiaAsistencia.abrir(SECCION, HOY, HOY);

    expect(() => dia.exigirEscritura()).not.toThrow();
  });
});

describe('DiaAsistencia: registrar el día completo', () => {
  const TODOS_PRESENTES: RegistroEntrada[] = [
    { matriculaId: 'm1', estado: 'PRESENTE' },
    { matriculaId: 'm2', estado: 'PRESENTE' },
    { matriculaId: 'm3', estado: 'PRESENTE' },
  ];

  function diaConAlumnos(registros: RegistroGuardado[] = []): DiaAsistencia {
    const dia = DiaAsistencia.abrir(SECCION, HOY, HOY);
    dia.cargar(ALUMNOS, registros);
    return dia;
  }

  it('guarda a todos: devuelve las entradas a escribir y la vista muestra los registros', () => {
    const dia = diaConAlumnos();

    const aEscribir = dia.registrar([
      { matriculaId: 'm1', estado: 'PRESENTE' },
      { matriculaId: 'm2', estado: 'AUSENTE', observacion: 'Con fiebre' },
      { matriculaId: 'm3', estado: 'TARDANZA' },
    ]);

    expect(aEscribir).toEqual([
      { matriculaId: 'm1', estado: 'PRESENTE', observacion: null },
      { matriculaId: 'm2', estado: 'AUSENTE', observacion: 'Con fiebre' },
      { matriculaId: 'm3', estado: 'TARDANZA', observacion: null },
    ]);
    const vista = dia.aVista();
    expect(vista.registroExiste).toBe(true);
    expect(vista.alumnos.map((a) => [a.matriculaId, a.registro])).toEqual([
      ['m1', { estado: 'PRESENTE', observacion: null }],
      ['m2', { estado: 'AUSENTE', observacion: 'Con fiebre' }],
      ['m3', { estado: 'TARDANZA', observacion: null }],
    ]);
  });

  it('normaliza las observaciones: las recorta y las deja en null si están en blanco', () => {
    const dia = diaConAlumnos();

    const aEscribir = dia.registrar([
      { matriculaId: 'm1', estado: 'PRESENTE', observacion: '   ' },
      { matriculaId: 'm2', estado: 'PRESENTE', observacion: '  Llegó con su madre  ' },
      { matriculaId: 'm3', estado: 'PRESENTE', observacion: null },
    ]);

    expect(aEscribir.map((e) => e.observacion)).toEqual([null, 'Llegó con su madre', null]);
  });

  it('con un registro ya existente lanza REGISTRO_YA_EXISTE', () => {
    const dia = diaConAlumnos([registro('m1', 'PRESENTE')]);

    expect(errorDe(() => dia.registrar(TODOS_PRESENTES)).codigo).toBe(
      CodigoErrorAsistencia.REGISTRO_YA_EXISTE,
    );
  });

  it('si el único registro del día es de una matrícula anulada, también cuenta como ya existente', () => {
    const dia = diaConAlumnos([registro('m-anulada', 'AUSENTE')]);

    expect(errorDe(() => dia.registrar(TODOS_PRESENTES)).codigo).toBe(
      CodigoErrorAsistencia.REGISTRO_YA_EXISTE,
    );
  });

  it('si falta un alumno lanza ALUMNOS_INCOMPLETOS con el que falta', () => {
    const dia = diaConAlumnos();

    const error = errorDe(() => dia.registrar(TODOS_PRESENTES.slice(0, 2)));

    expect(error.codigo).toBe(CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS);
    expect(error.detalle).toEqual({ faltan: ['m3'], sobran: [] });
  });

  it('si un alumno aparece dos veces o es ajeno lanza ALUMNOS_INCOMPLETOS con los que sobran', () => {
    const dia = diaConAlumnos();

    const error = errorDe(() =>
      dia.registrar([
        ...TODOS_PRESENTES,
        { matriculaId: 'm1', estado: 'AUSENTE' },
        { matriculaId: 'x', estado: 'PRESENTE' },
      ]),
    );

    expect(error.codigo).toBe(CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS);
    expect(error.detalle).toEqual({ faltan: [], sobran: ['m1', 'x'] });
  });

  it('con una lista vacía: ALUMNOS_INCOMPLETOS si la sección tiene alumnos y SECCION_SIN_ALUMNOS si no', () => {
    const conAlumnos = diaConAlumnos();
    const sinAlumnos = DiaAsistencia.abrir(SECCION, HOY, HOY);
    sinAlumnos.cargar([], []);

    const errorConAlumnos = errorDe(() => conAlumnos.registrar([]));

    expect(errorConAlumnos.codigo).toBe(CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS);
    expect(errorConAlumnos.detalle).toEqual({ faltan: ['m1', 'm2', 'm3'], sobran: [] });
    expect(errorDe(() => sinAlumnos.registrar([])).codigo).toBe(
      CodigoErrorAsistencia.SECCION_SIN_ALUMNOS,
    );
  });

  it('si falla, el estado del día no cambia', () => {
    const dia = diaConAlumnos();

    errorDe(() => dia.registrar(TODOS_PRESENTES.slice(0, 2)));

    expect(dia.aVista().registroExiste).toBe(false);
    expect(dia.aVista().alumnos.every((a) => a.registro === null)).toBe(true);
  });
});

describe('DiaAsistencia: corregir el día', () => {
  function diaConRegistros(registros: RegistroGuardado[]): DiaAsistencia {
    const dia = DiaAsistencia.abrir(SECCION, HOY, HOY);
    dia.cargar(ALUMNOS, registros);
    return dia;
  }

  const DOS_REGISTRADOS = [registro('m1', 'PRESENTE', 'Puntual'), registro('m2', 'PRESENTE')];

  it('sin registro del día lanza REGISTRO_NO_EXISTE', () => {
    const dia = diaConRegistros([]);

    expect(errorDe(() => dia.corregir([{ matriculaId: 'm1', estado: 'AUSENTE' }])).codigo).toBe(
      CodigoErrorAsistencia.REGISTRO_NO_EXISTE,
    );
  });

  it('cambiar un estado actualiza solo esa fila, conserva su observación y la vista lo refleja', () => {
    const dia = diaConRegistros(DOS_REGISTRADOS);

    const plan = dia.corregir([{ matriculaId: 'm1', estado: 'AUSENTE' }]);

    expect(plan).toEqual({ crear: [], actualizar: [{ matriculaId: 'm1', estado: 'AUSENTE' }] });
    const m1 = dia.aVista().alumnos.find((a) => a.matriculaId === 'm1');
    expect(m1?.registro).toEqual({ estado: 'AUSENTE', observacion: 'Puntual' });
  });

  it('cambiar solo la observación actualiza solo la observación', () => {
    const dia = diaConRegistros(DOS_REGISTRADOS);

    const plan = dia.corregir([{ matriculaId: 'm2', observacion: '  Salió temprano  ' }]);

    expect(plan.actualizar).toEqual([{ matriculaId: 'm2', observacion: 'Salió temprano' }]);
    const m2 = dia.aVista().alumnos.find((a) => a.matriculaId === 'm2');
    expect(m2?.registro).toEqual({ estado: 'PRESENTE', observacion: 'Salió temprano' });
  });

  it('agrega a un alumno confirmado después de guardar: se crea su registro y aparece en la vista', () => {
    const dia = diaConRegistros(DOS_REGISTRADOS);

    const plan = dia.corregir([{ matriculaId: 'm3', estado: 'TARDANZA' }]);

    expect(plan).toEqual({
      crear: [{ matriculaId: 'm3', estado: 'TARDANZA', observacion: null }],
      actualizar: [],
    });
    const m3 = dia.aVista().alumnos.find((a) => a.matriculaId === 'm3');
    expect(m3?.registro).toEqual({ estado: 'TARDANZA', observacion: null });
  });

  it('una matrícula ajena a la sección lanza MATRICULA_AJENA', () => {
    const dia = diaConRegistros(DOS_REGISTRADOS);

    expect(errorDe(() => dia.corregir([{ matriculaId: 'x', estado: 'PRESENTE' }])).codigo).toBe(
      CodigoErrorAsistencia.MATRICULA_AJENA,
    );
  });

  it('un alumno nuevo sin estado lanza ESTADO_OBLIGATORIO', () => {
    const dia = diaConRegistros(DOS_REGISTRADOS);

    expect(errorDe(() => dia.corregir([{ matriculaId: 'm3', observacion: 'Llegó' }])).codigo).toBe(
      CodigoErrorAsistencia.ESTADO_OBLIGATORIO,
    );
  });

  it('un cambio idéntico a lo guardado devuelve un plan vacío y la vista queda igual', () => {
    const dia = diaConRegistros(DOS_REGISTRADOS);
    const antes = dia.aVista();

    const plan = dia.corregir([{ matriculaId: 'm1', estado: 'PRESENTE', observacion: 'Puntual' }]);

    expect(plan).toEqual({ crear: [], actualizar: [] });
    expect(dia.aVista()).toEqual(antes);
  });

  it('el registro de una matrícula anulada queda intacto y no entra en el plan', () => {
    const dia = diaConRegistros([...DOS_REGISTRADOS, registro('m-anulada', 'AUSENTE')]);

    const plan = dia.corregir([{ matriculaId: 'm1', estado: 'TARDANZA' }]);

    expect(plan.actualizar.map((c) => c.matriculaId)).toEqual(['m1']);
    expect(plan.crear).toEqual([]);
    expect(dia.aVista().registroExiste).toBe(true);
  });

  it('un cambio sobre una matrícula anulada lanza MATRICULA_AJENA', () => {
    const dia = diaConRegistros([...DOS_REGISTRADOS, registro('m-anulada', 'AUSENTE')]);

    expect(
      errorDe(() => dia.corregir([{ matriculaId: 'm-anulada', estado: 'PRESENTE' }])).codigo,
    ).toBe(CodigoErrorAsistencia.MATRICULA_AJENA);
  });

  it('si falla a mitad de los cambios, el estado del día no cambia', () => {
    const dia = diaConRegistros(DOS_REGISTRADOS);
    const antes = dia.aVista();

    errorDe(() =>
      dia.corregir([
        { matriculaId: 'm1', estado: 'AUSENTE' },
        { matriculaId: 'x', estado: 'PRESENTE' },
      ]),
    );

    expect(dia.aVista()).toEqual(antes);
  });
});

describe('DiaAsistencia.exigirSinRepetidos', () => {
  it('con la misma matrícula dos veces lanza ALUMNOS_INCOMPLETOS con la repetida, sin necesitar datos cargados', () => {
    const error = errorDe(() =>
      DiaAsistencia.exigirSinRepetidos([
        { matriculaId: 'm1', estado: 'AUSENTE' },
        { matriculaId: 'm2', estado: 'PRESENTE' },
        { matriculaId: 'm1', observacion: 'otra vez' },
      ]),
    );

    expect(error.codigo).toBe(CodigoErrorAsistencia.ALUMNOS_INCOMPLETOS);
    expect(error.detalle).toEqual({ faltan: [], sobran: ['m1'] });
  });

  it('con matrículas distintas no lanza', () => {
    expect(() =>
      DiaAsistencia.exigirSinRepetidos([
        { matriculaId: 'm1', estado: 'AUSENTE' },
        { matriculaId: 'm2', estado: 'PRESENTE' },
      ]),
    ).not.toThrow();
  });
});
