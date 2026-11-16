/**
 * @description Pruebas de la edición de los vínculos de un estudiante o de un apoderado: lectura, reglas de
 * mínimo y de principal comprobadas antes de escribir, y cuentas de los apoderados nuevos.
 */
import {
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import type {
  ApoderadoDelEstudiante,
  EstudianteDelApoderado,
  VinculoConApoderado,
  VinculoConEstudiante,
} from '../../dominio/tipos/vinculos.types.js';
import { EditarVinculosService } from '../editar-vinculos.service.js';

function apoderadoActual(id: string, sobrescribir: Partial<ApoderadoDelEstudiante> = {}) {
  return {
    apoderadoId: id,
    personaId: `per-${id}`,
    nombreCompleto: `Apoderado ${id}`,
    dni: '40000000',
    parentesco: 'MADRE',
    esPrincipal: false,
    cantidadEstudiantes: 2,
    ...sobrescribir,
  } as ApoderadoDelEstudiante;
}

function estudianteActual(id: string, sobrescribir: Partial<EstudianteDelApoderado> = {}) {
  return {
    estudianteId: id,
    nombreCompleto: `Estudiante ${id}`,
    dni: '71234567',
    gradoActual: null,
    parentesco: 'MADRE',
    esPrincipal: false,
    otrosApoderados: 1,
    apoderadoPrincipal: null,
    ...sobrescribir,
  } as EstudianteDelApoderado;
}

interface Opciones {
  apoderadosActuales?: ApoderadoDelEstudiante[] | null;
  estudiantesActuales?: EstudianteDelApoderado[] | null;
  apoderadosExisten?: boolean;
  estudiantesExisten?: boolean;
  dnisEnUso?: string[];
  correosEnUso?: string[];
  fallaCuenta?: boolean;
}

function crear(opciones: Opciones = {}) {
  const repositorio = {
    obtenerApoderadosDeEstudiante: vi
      .fn()
      .mockResolvedValue(
        opciones.apoderadosActuales === undefined
          ? [apoderadoActual('a', { esPrincipal: true })]
          : opciones.apoderadosActuales,
      ),
    obtenerEstudiantesDeApoderado: vi
      .fn()
      .mockResolvedValue(
        opciones.estudiantesActuales === undefined
          ? [estudianteActual('e1', { esPrincipal: true })]
          : opciones.estudiantesActuales,
      ),
    apoderadosVigentesExisten: vi.fn().mockResolvedValue(opciones.apoderadosExisten ?? true),
    estudiantesVigentesExisten: vi.fn().mockResolvedValue(opciones.estudiantesExisten ?? true),
    dnisEnUso: vi.fn().mockResolvedValue(opciones.dnisEnUso ?? []),
    correosEnUso: vi.fn().mockResolvedValue(opciones.correosEnUso ?? []),
    reemplazarApoderadosDeEstudiante: vi.fn().mockResolvedValue([]),
    reemplazarEstudiantesDeApoderado: vi.fn().mockResolvedValue({
      estudiantesCreados: 0,
      estudiantesVinculados: 0,
      estudiantesQuitados: 0,
    }),
  };
  const generarCredencialesPersona = vi
    .fn()
    .mockImplementation(() =>
      opciones.fallaCuenta ? Promise.reject(new Error('SMTP caído')) : Promise.resolve({}),
    );
  const servicio = new EditarVinculosService(
    repositorio as never,
    {
      generarCredencialesPersona,
    } as never,
  );
  return { servicio, repositorio, generarCredencialesPersona };
}

const principal = (id: string, extra: Partial<VinculoConApoderado> = {}): VinculoConApoderado => ({
  apoderadoId: id,
  parentesco: 'MADRE',
  esPrincipal: true,
  ...extra,
});

const nuevoApoderado: VinculoConApoderado = {
  nuevo: {
    nombres: 'Luis',
    apellidoPaterno: 'Torres',
    dni: '40111222',
    fechaNacimiento: new Date('1980-01-01'),
    correoAcceso: ' Luis@Familia.pe ',
  },
  parentesco: 'PADRE',
  esPrincipal: false,
};

describe('EditarVinculosService · lectura', () => {
  it('V1: devuelve los apoderados del estudiante y 404 si no existe', async () => {
    const { servicio } = crear();
    expect(await servicio.apoderadosDeEstudiante('est-1')).toHaveLength(1);

    const sin = crear({ apoderadosActuales: null });
    await expect(sin.servicio.apoderadosDeEstudiante('est-x')).rejects.toThrow(NotFoundException);
  });

  it('V2: devuelve los estudiantes del apoderado y 404 si no existe', async () => {
    const { servicio } = crear();
    expect(await servicio.estudiantesDeApoderado('apo-1')).toHaveLength(1);

    const sin = crear({ estudiantesActuales: null });
    await expect(sin.servicio.estudiantesDeApoderado('apo-x')).rejects.toThrow(NotFoundException);
  });
});

describe('EditarVinculosService.reemplazarApoderadosDeEstudiante', () => {
  it('V1: reemplaza el conjunto y devuelve lo creado sin cuentas pendientes', async () => {
    const { servicio, repositorio } = crear({
      apoderadosActuales: [apoderadoActual('a', { esPrincipal: true }), apoderadoActual('b')],
    });

    const resultado = await servicio.reemplazarApoderadosDeEstudiante('est-1', [
      principal('a', { parentesco: 'TUTOR_LEGAL' }),
    ]);

    expect(repositorio.reemplazarApoderadosDeEstudiante).toHaveBeenCalledWith('est-1', [
      principal('a', { parentesco: 'TUTOR_LEGAL' }),
    ]);
    expect(resultado).toEqual({ apoderadosNuevos: [], cuentasPendientes: [] });
  });

  it('V3: dejar al estudiante sin apoderados responde 400 sin escribir', async () => {
    const { servicio, repositorio } = crear();

    await expect(servicio.reemplazarApoderadosDeEstudiante('est-1', [])).rejects.toThrow(
      BadRequestException,
    );
    expect(repositorio.reemplazarApoderadosDeEstudiante).not.toHaveBeenCalled();
  });

  it('V4: sin un único principal responde 400', async () => {
    const { servicio } = crear();

    await expect(
      servicio.reemplazarApoderadosDeEstudiante('est-1', [principal('a', { esPrincipal: false })]),
    ).rejects.toThrow('Debe haber exactamente un apoderado principal');
  });

  it('V3: quitar a un apoderado cuyo único estudiante es este responde 422 con su nombre', async () => {
    const { servicio, repositorio } = crear({
      apoderadosActuales: [
        apoderadoActual('a', { esPrincipal: true }),
        apoderadoActual('b', { cantidadEstudiantes: 1 }),
      ],
    });

    await expect(
      servicio.reemplazarApoderadosDeEstudiante('est-1', [principal('a')]),
    ).rejects.toThrow(UnprocessableEntityException);
    await expect(
      servicio.reemplazarApoderadosDeEstudiante('est-1', [principal('a')]),
    ).rejects.toThrow('Quitar a Apoderado b lo dejaría sin estudiantes a cargo');
    expect(repositorio.reemplazarApoderadosDeEstudiante).not.toHaveBeenCalled();
  });

  it('V1: un apoderado existente que ya no existe responde 422 sin escribir', async () => {
    const { servicio, repositorio } = crear({ apoderadosExisten: false });

    await expect(
      servicio.reemplazarApoderadosDeEstudiante('est-1', [principal('a')]),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(repositorio.reemplazarApoderadosDeEstudiante).not.toHaveBeenCalled();
  });

  it('V1: DNI o correo de un apoderado nuevo en uso responde 409 sin escribir', async () => {
    const dni = crear({ dnisEnUso: ['40111222'] });
    await expect(
      dni.servicio.reemplazarApoderadosDeEstudiante('est-1', [principal('a'), nuevoApoderado]),
    ).rejects.toThrow(ConflictException);

    const correo = crear({ correosEnUso: ['luis@familia.pe'] });
    await expect(
      correo.servicio.reemplazarApoderadosDeEstudiante('est-1', [principal('a'), nuevoApoderado]),
    ).rejects.toThrow('El correo luis@familia.pe ya está registrado en el sistema');
    expect(correo.repositorio.reemplazarApoderadosDeEstudiante).not.toHaveBeenCalled();
  });

  it('V6: genera la cuenta de cada apoderado nuevo y, si falla, informa su correo sin deshacer el cambio', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear();
    repositorio.reemplazarApoderadosDeEstudiante.mockResolvedValue([
      {
        apoderadoId: 'apo-n',
        personaId: 'per-n',
        correoAcceso: 'luis@familia.pe',
        nombres: 'Luis',
      },
    ]);

    const ok = await servicio.reemplazarApoderadosDeEstudiante('est-1', [
      principal('a'),
      nuevoApoderado,
    ]);

    expect(generarCredencialesPersona).toHaveBeenCalledWith({
      personaId: 'per-n',
      correoAcceso: 'luis@familia.pe',
      rolNombre: Rol.APODERADO,
      nombresPersona: 'Luis',
    });
    expect(ok.cuentasPendientes).toEqual([]);

    const falla = crear({ fallaCuenta: true });
    falla.repositorio.reemplazarApoderadosDeEstudiante.mockResolvedValue([
      {
        apoderadoId: 'apo-n',
        personaId: 'per-n',
        correoAcceso: 'luis@familia.pe',
        nombres: 'Luis',
      },
    ]);
    const logger = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const resultado = await falla.servicio.reemplazarApoderadosDeEstudiante('est-1', [
      principal('a'),
      nuevoApoderado,
    ]);
    expect(resultado.cuentasPendientes).toEqual(['luis@familia.pe']);
    logger.mockRestore();
  });

  it('V1: el estudiante que no existe responde 404', async () => {
    const { servicio } = crear({ apoderadosActuales: null });

    await expect(
      servicio.reemplazarApoderadosDeEstudiante('est-x', [principal('a')]),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('EditarVinculosService.reemplazarEstudiantesDeApoderado', () => {
  const conservar = (
    id: string,
    esPrincipal: boolean,
    extra: Partial<VinculoConEstudiante> = {},
  ): VinculoConEstudiante => ({ estudianteId: id, parentesco: 'MADRE', esPrincipal, ...extra });

  const nuevoEstudiante: VinculoConEstudiante = {
    nuevo: {
      nombres: 'Ana',
      apellidoPaterno: 'Pérez',
      dni: '71234568',
      fechaNacimiento: new Date('2012-03-01'),
      genero: 'Femenino',
      correo: ' Familia@Correo.com ',
    },
    parentesco: 'MADRE',
    esPrincipal: true,
  };

  it('V2: reemplaza el conjunto con un estudiante nuevo y devuelve lo que cambió', async () => {
    const { servicio, repositorio } = crear();
    repositorio.reemplazarEstudiantesDeApoderado.mockResolvedValue({
      estudiantesCreados: 1,
      estudiantesVinculados: 0,
      estudiantesQuitados: 0,
    });

    const resultado = await servicio.reemplazarEstudiantesDeApoderado('apo-1', [
      conservar('e1', true),
      nuevoEstudiante,
    ]);

    const enviado = repositorio.reemplazarEstudiantesDeApoderado.mock.calls[0]![1] as {
      nuevo?: { correo?: string };
    }[];
    expect(enviado[1]!.nuevo!.correo).toBe('familia@correo.com');
    expect(resultado.estudiantesCreados).toBe(1);
  });

  it('V3: dejar al apoderado sin estudiantes cuando ya tenía responde 422 sin escribir', async () => {
    const { servicio, repositorio } = crear();

    await expect(servicio.reemplazarEstudiantesDeApoderado('apo-1', [])).rejects.toThrow(
      'Un apoderado con estudiantes a cargo debe conservar al menos uno.',
    );
    expect(repositorio.reemplazarEstudiantesDeApoderado).not.toHaveBeenCalled();
  });

  it('V5: un apoderado que no tenía estudiantes puede seguir sin ellos', async () => {
    const { servicio, repositorio } = crear({ estudiantesActuales: [] });

    await servicio.reemplazarEstudiantesDeApoderado('apo-1', []);

    expect(repositorio.reemplazarEstudiantesDeApoderado).toHaveBeenCalledWith('apo-1', []);
  });

  it('V4: quitar a un estudiante donde es el principal y hay otros apoderados responde 422 con su nombre', async () => {
    const { servicio, repositorio } = crear({
      estudiantesActuales: [
        estudianteActual('e1', { esPrincipal: true, otrosApoderados: 1 }),
        estudianteActual('e2'),
      ],
    });

    await expect(
      servicio.reemplazarEstudiantesDeApoderado('apo-1', [conservar('e2', false)]),
    ).rejects.toThrow(
      'Es el apoderado principal de Estudiante e1 y tiene otros apoderados: cambie el principal desde la ficha del estudiante antes de quitarlo.',
    );
    expect(repositorio.reemplazarEstudiantesDeApoderado).not.toHaveBeenCalled();
  });

  it('V2: un estudiante repetido responde 400 y uno existente inexistente 422', async () => {
    const repetido = crear();
    await expect(
      repetido.servicio.reemplazarEstudiantesDeApoderado('apo-1', [
        conservar('e1', true),
        conservar('e1', true),
      ]),
    ).rejects.toThrow(BadRequestException);

    const inexistente = crear({ estudiantesExisten: false });
    await expect(
      inexistente.servicio.reemplazarEstudiantesDeApoderado('apo-1', [
        conservar('e1', true),
        conservar('e9', false),
      ]),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(inexistente.repositorio.estudiantesVigentesExisten).toHaveBeenCalledWith(['e9']);
  });

  it('V2: el DNI o el correo de un estudiante nuevo en uso responde 409 sin escribir', async () => {
    const dni = crear({ dnisEnUso: ['71234568'] });
    await expect(
      dni.servicio.reemplazarEstudiantesDeApoderado('apo-1', [
        conservar('e1', true),
        nuevoEstudiante,
      ]),
    ).rejects.toThrow(ConflictException);

    const correo = crear({ correosEnUso: ['familia@correo.com'] });
    await expect(
      correo.servicio.reemplazarEstudiantesDeApoderado('apo-1', [
        conservar('e1', true),
        nuevoEstudiante,
      ]),
    ).rejects.toThrow('El correo familia@correo.com ya está registrado en el sistema');
    expect(correo.repositorio.reemplazarEstudiantesDeApoderado).not.toHaveBeenCalled();
  });

  it('V2: el apoderado que no existe responde 404', async () => {
    const { servicio } = crear({ estudiantesActuales: null });

    await expect(servicio.reemplazarEstudiantesDeApoderado('apo-x', [])).rejects.toThrow(
      NotFoundException,
    );
  });
});
