import { BadRequestException, ConflictException, HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CodigoErrorHorario } from '../../dominio/errores/codigo-error-horario.js';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { TipoCruce } from '../../dominio/modelo/tipo-cruce.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';

/** Reglas del espacio (aula o sala) de cada clase al armar el horario. */

const AULA_BASE = { id: 'base', nombre: 'Aula 101', capacidad: 35 };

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

function cuerpo(error: HttpException): {
  codigo?: string;
  detalle?: Array<Record<string, unknown>>;
} {
  return error.getResponse() as { codigo?: string; detalle?: Array<Record<string, unknown>> };
}

const LUNES_1 = { componenteId: 'mat', docenteId: 'd1', dia: DiaSemana.LUNES, franjaIds: ['f1'] };

async function conBorrador(conAulaBase = true) {
  const escenario = crearEscenario();
  if (conAulaBase) {
    escenario.estructura.secciones[0]!.aulaBase = AULA_BASE;
  }
  await escenario.armado.crearBorrador('s1');
  return escenario;
}

function espaciosDelHorario(escenario: Awaited<ReturnType<typeof conBorrador>>) {
  return escenario.horarios.horarios
    .get('s1')!
    .asignaciones.flatMap((a) => a.bloques.map((b) => b.espacioId));
}

describe('ArmadoHorarioService.colocarClase: espacio propio', () => {
  it('guarda el espacio propio de la clase', async () => {
    const e = await conBorrador();

    await e.armado.colocarClase('s1', { ...LUNES_1, espacioId: 'sala' });

    expect(espaciosDelHorario(e)).toEqual(['sala']);
  });

  it('un espacio que no existe se rechaza con su código', async () => {
    const e = await conBorrador();

    const error = await capturar(e.armado.colocarClase('s1', { ...LUNES_1, espacioId: 'nada' }));

    expect(error).toBeInstanceOf(BadRequestException);
    expect(cuerpo(error).codigo).toBe('ESPACIO_NO_ENCONTRADO');
  });

  it('un espacio inactivo se rechaza', async () => {
    const e = await conBorrador();

    const error = await capturar(e.armado.colocarClase('s1', { ...LUNES_1, espacioId: 'cerrada' }));

    expect(cuerpo(error).codigo).toBe('ESPACIO_INACTIVO');
  });

  it('un espacio con capacidad menor que el aforo de la sección se rechaza', async () => {
    const e = await conBorrador();

    const error = await capturar(e.armado.colocarClase('s1', { ...LUNES_1, espacioId: 'chica' }));

    expect(cuerpo(error).codigo).toBe('ESPACIO_CAPACIDAD_INSUFICIENTE');
  });

  it('choca con otra sección que usa ese espacio propio en la misma franja', async () => {
    const e = await conBorrador();
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'sala', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ];

    const error = await capturar(e.armado.colocarClase('s1', { ...LUNES_1, espacioId: 'sala' }));

    expect(error).toBeInstanceOf(ConflictException);
    expect(cuerpo(error).codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(cuerpo(error).detalle).toEqual([
      expect.objectContaining({
        tipo: TipoCruce.ESPACIO,
        franjaId: 'f1',
        seccionId: 's2',
        espacioId: 'sala',
      }),
    ]);
  });

  it('choca con el aula base de otra sección que tiene clase a esa hora (ocupación efectiva)', async () => {
    const e = await conBorrador();
    // 2.º B usa su aula base «lab» el lunes a la 1.ª hora
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'lab', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ];

    const error = await capturar(e.armado.colocarClase('s1', { ...LUNES_1, espacioId: 'lab' }));

    expect(cuerpo(error).codigo).toBe(CodigoErrorHorario.CRUCE);
  });

  it('el mismo espacio en otra franja u otro día no choca', async () => {
    const e = await conBorrador();
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'sala', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f2' },
      { espacioId: 'sala', seccionId: 's2', dia: DiaSemana.MARTES, franjaId: 'f1' },
    ];

    await e.armado.colocarClase('s1', { ...LUNES_1, espacioId: 'sala' });

    expect(espaciosDelHorario(e)).toEqual(['sala']);
  });
});

describe('ArmadoHorarioService.colocarClase: clase sin espacio propio', () => {
  it('usa el aula base: choca si otra sección ya reserva esa aula a esa hora', async () => {
    const e = await conBorrador();
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'base', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ];

    const error = await capturar(e.armado.colocarClase('s1', LUNES_1));

    expect(cuerpo(error).codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(cuerpo(error).detalle?.[0]).toMatchObject({
      tipo: TipoCruce.ESPACIO,
      espacioId: 'base',
    });
  });

  it('la clase queda sin espacio propio (se usa el aula base al consultar)', async () => {
    const e = await conBorrador();

    await e.armado.colocarClase('s1', LUNES_1);

    expect(espaciosDelHorario(e)).toEqual([null]);
  });

  it('una sección sin aula base ni espacio propio no consulta ocupación de espacios', async () => {
    const e = await conBorrador(false);

    await e.armado.colocarClase('s1', LUNES_1);

    expect(e.ocupacionEspacio.consultas).toBe(0);
  });
});

describe('ArmadoHorarioService.cambiarEspacioClase', () => {
  async function conClase() {
    const e = await conBorrador();
    await e.armado.colocarClase('s1', { ...LUNES_1, franjaIds: ['f1', 'f2'] });
    return e;
  }

  it('cambia el espacio de las franjas indicadas', async () => {
    const e = await conClase();

    await e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1', 'f2'], 'sala');

    expect(espaciosDelHorario(e)).toEqual(['sala', 'sala']);
  });

  it('con null la clase vuelve al aula de la sección', async () => {
    const e = await conClase();
    await e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1', 'f2'], 'sala');

    await e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1', 'f2'], null);

    expect(espaciosDelHorario(e)).toEqual([null, null]);
  });

  it('valida el espacio como al colocar la clase', async () => {
    const e = await conClase();

    const inactivo = await capturar(
      e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1'], 'cerrada'),
    );
    const chico = await capturar(
      e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1'], 'chica'),
    );

    expect(cuerpo(inactivo).codigo).toBe('ESPACIO_INACTIVO');
    expect(cuerpo(chico).codigo).toBe('ESPACIO_CAPACIDAD_INSUFICIENTE');
  });

  it('rechaza el cambio si el espacio ya está ocupado en alguna de las franjas', async () => {
    const e = await conClase();
    e.ocupacionEspacio.ocupaciones = [
      { espacioId: 'sala', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f2' },
    ];

    const error = await capturar(
      e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1', 'f2'], 'sala'),
    );

    expect(cuerpo(error).codigo).toBe(CodigoErrorHorario.CRUCE);
    expect(espaciosDelHorario(e)).toEqual([null, null]);
  });

  it('en un horario aprobado no se puede cambiar el espacio de una clase', async () => {
    const e = await conClase();
    const horario = e.horarios.horarios.get('s1')!;
    // Se fuerza el estado aprobado sin pasar por la aprobación completa
    (horario as unknown as { estadoActual: string }).estadoActual = 'PUBLICADO';

    const error = await capturar(
      e.armado.cambiarEspacioClase('s1', DiaSemana.LUNES, ['f1'], 'sala'),
    );

    expect(cuerpo(error).codigo).toBe(CodigoErrorHorario.HORARIO_NO_EDITABLE);
  });
});
