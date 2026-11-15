import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DiaSemana } from '../../dominio/modelo/dia-semana.js';
import { EstadoHorario } from '../../dominio/modelo/estado-horario.js';
import { crearEscenario } from './dobles-memoria.doble-spec.js';
import { CodigoAdvertencia } from '../../dominio/modelo/codigo-advertencia.js';
import { EstadoAnioEscolar } from '../../dominio/modelo/estado-anio-escolar.js';
import { TipoCruce } from '../../dominio/modelo/tipo-cruce.js';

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

describe('ArmadoHorarioService.crearBorrador', () => {
  it('crea un horario vacío en borrador', async () => {
    const { armado, horarios } = crearEscenario();

    const horario = await armado.crearBorrador('s1');

    expect(horario.estado).toBe(EstadoHorario.BORRADOR);
    expect(horarios.horarios.has('s1')).toBe(true);
  });

  it('rechaza una sección inexistente', async () => {
    const { armado } = crearEscenario();

    await expect(armado.crearBorrador('nada')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rechaza si el año no tiene jornada configurada', async () => {
    const { armado, jornadas } = crearEscenario();
    jornadas.jornadas.clear();

    await expect(armado.crearBorrador('s1')).rejects.toThrow(
      new ConflictException(
        'El año escolar aún no tiene la jornada configurada. Pida al Director que la configure.',
      ),
    );
  });

  it('rechaza si el año está cerrado', async () => {
    const { armado, estructura } = crearEscenario();
    estructura.secciones = estructura.secciones.map((s) => ({
      ...s,
      estadoAnio: EstadoAnioEscolar.CERRADO,
    }));

    await expect(armado.crearBorrador('s1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza crear un segundo horario para la misma sección', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');

    await expect(armado.crearBorrador('s1')).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('ArmadoHorarioService.colocarClase', () => {
  const clase = {
    componenteId: 'mat',
    docenteId: 'd1',
    dia: DiaSemana.LUNES,
    franjaIds: ['f1', 'f2'],
  };

  it('coloca la clase y guarda el horario', async () => {
    const { armado, horarios } = crearEscenario();
    await armado.crearBorrador('s1');

    await armado.colocarClase('s1', clase);

    expect(horarios.horarios.get('s1')?.buscarAsignacion('mat')?.cantidadBloques).toBe(2);
    expect(horarios.guardados).toBe(1);
  });

  it('rechaza si la sección aún no tiene horario', async () => {
    const { armado } = crearEscenario();

    await expect(armado.colocarClase('s1', clase)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rechaza un curso que no es del grado', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');

    await expect(
      armado.colocarClase('s1', { ...clase, componenteId: 'otro' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza un docente no habilitado para el curso', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');

    await expect(armado.colocarClase('s1', { ...clase, docenteId: 'd3' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rechaza el cruce de docente con otra sección y conserva el código y el detalle', async () => {
    const { armado, ocupacion, horarios } = crearEscenario();
    await armado.crearBorrador('s1');
    ocupacion.ocupaciones = [
      { docenteId: 'd1', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f2' },
    ];

    const error = await capturar(armado.colocarClase('s1', clase));

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({
      codigo: 'CRUCE',
      detalle: [{ tipo: TipoCruce.DOCENTE, franjaId: 'f2', seccionId: 's2' }],
    });
    expect(horarios.guardados).toBe(0);
  });

  it('no cuenta como cruce la ocupación del propio docente en esta misma sección', async () => {
    const { armado, ocupacion } = crearEscenario();
    await armado.crearBorrador('s1');
    ocupacion.ocupaciones = [
      { docenteId: 'd1', seccionId: 's1', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ];

    await expect(armado.colocarClase('s1', clase)).resolves.toHaveProperty('horario');
  });

  it('rechaza pasar las horas semanales del curso', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', clase);

    const error = await capturar(
      armado.colocarClase('s1', { ...clase, dia: DiaSemana.MARTES, franjaIds: ['f1'] }),
    );

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({ codigo: 'HORAS_EXCEDIDAS' });
  });

  it('rechaza franjas no consecutivas con un error 400', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');

    await expect(
      armado.colocarClase('s1', { ...clase, franjaIds: ['f1', 'f3'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza modificar un año cerrado', async () => {
    const { armado, estructura } = crearEscenario();
    await armado.crearBorrador('s1');
    estructura.secciones = estructura.secciones.map((s) => ({
      ...s,
      estadoAnio: EstadoAnioEscolar.CERRADO,
    }));

    await expect(armado.colocarClase('s1', clase)).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza modificar un horario aprobado', async () => {
    const { armado, aprobacion } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', clase);
    await armado.colocarClase('s1', {
      componenteId: 'com',
      docenteId: 'd2',
      dia: DiaSemana.MARTES,
      franjaIds: ['f1'],
    });
    await aprobacion.aprobar('s1', 'admin1');

    const error = await capturar(
      armado.colocarClase('s1', { ...clase, dia: DiaSemana.VIERNES, franjaIds: ['f1'] }),
    );

    expect(error.getResponse()).toMatchObject({ codigo: 'HORARIO_NO_EDITABLE' });
  });
});

describe('ArmadoHorarioService.quitarClase y reasignarDocente', () => {
  const clase = {
    componenteId: 'mat',
    docenteId: 'd1',
    dia: DiaSemana.LUNES,
    franjaIds: ['f1', 'f2'],
  };

  it('quita una franja y guarda', async () => {
    const { armado, horarios } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', clase);

    await armado.quitarClase('s1', DiaSemana.LUNES, ['f2']);

    expect(horarios.horarios.get('s1')?.buscarAsignacion('mat')?.cantidadBloques).toBe(1);
  });

  it('rechaza quitar una franja vacía con un error 400', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');

    await expect(armado.quitarClase('s1', DiaSemana.LUNES, ['f5'])).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('cambia el docente del curso si está habilitado y libre', async () => {
    const { armado, horarios } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', clase);

    await armado.reasignarDocente('s1', 'mat', 'd2');

    expect(horarios.horarios.get('s1')?.buscarAsignacion('mat')?.docenteId).toBe('d2');
  });

  it('rechaza reasignar a un docente que no está habilitado', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', clase);

    await expect(armado.reasignarDocente('s1', 'mat', 'd3')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rechaza reasignar a un docente con cruce en otra sección', async () => {
    const { armado, ocupacion } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', clase);
    ocupacion.ocupaciones = [
      { docenteId: 'd2', seccionId: 's2', dia: DiaSemana.LUNES, franjaId: 'f1' },
    ];

    await expect(armado.reasignarDocente('s1', 'mat', 'd2')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

describe('ArmadoHorarioService: docente no disponible', () => {
  const clase = {
    componenteId: 'mat',
    docenteId: 'd1',
    dia: DiaSemana.LUNES,
    franjaIds: ['f1'],
  };

  it('al colocar con un docente desactivado dice que no se encuentra disponible', async () => {
    const { armado, docentes } = crearEscenario();
    await armado.crearBorrador('s1');
    docentes.desactivar('d1');

    const error = await capturar(armado.colocarClase('s1', clase));

    expect(error.getResponse()).toMatchObject({
      codigo: CodigoAdvertencia.DOCENTE_NO_DISPONIBLE,
      message: 'El docente no se encuentra disponible; elija otro docente',
    });
  });

  it('un docente activo pero no habilitado sigue recibiendo el mensaje de siempre', async () => {
    const { armado } = crearEscenario();
    await armado.crearBorrador('s1');

    const error = await capturar(armado.colocarClase('s1', { ...clase, docenteId: 'd3' }));

    expect(error.getResponse()).toMatchObject({
      message: 'El docente no está habilitado para dictar este curso',
    });
  });

  it('se puede cambiar el docente desactivado por otro disponible', async () => {
    const { armado, docentes, horarios } = crearEscenario();
    await armado.crearBorrador('s1');
    await armado.colocarClase('s1', clase);
    docentes.desactivar('d1');

    await armado.reasignarDocente('s1', 'mat', 'd2');

    expect(horarios.horarios.get('s1')?.buscarAsignacion('mat')?.docenteId).toBe('d2');
  });
});
