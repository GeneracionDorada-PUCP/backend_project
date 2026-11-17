/**
 * @description Pruebas del alta de un estudiante con sus apoderados: validaciones previas sin escribir
 * nada, la transacción única del adaptador y las cuentas de los apoderados nuevos, que se generan
 * después y no deshacen el alta si fallan.
 */
import {
  BadRequestException,
  ConflictException,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import type { VinculoConApoderado } from '../../../vinculos/dominio/tipos/vinculos.types.js';
import {
  RegistrarEstudianteService,
  type DatosEstudianteARegistrar,
} from '../registrar-estudiante.service.js';

const estudiante = {
  nombres: 'Luis',
  apellidoPaterno: 'Pérez',
  dni: '71234567',
  fechaNacimiento: new Date('2012-03-01'),
  genero: 'Masculino',
};

const principalExistente: VinculoConApoderado = {
  apoderadoId: 'apo-1',
  parentesco: 'MADRE',
  esPrincipal: true,
};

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

function datos(apoderados: VinculoConApoderado[]): DatosEstudianteARegistrar {
  return { estudiante, apoderados };
}

interface Opciones {
  apoderadosExisten?: boolean;
  dnisEnUso?: string[];
  correosEnUso?: string[];
  fallaCuenta?: boolean;
  sinApoderadosNuevos?: boolean;
}

function crear(opciones: Opciones = {}) {
  const repositorio = {
    apoderadosVigentesExisten: vi.fn().mockResolvedValue(opciones.apoderadosExisten ?? true),
    dnisEnUso: vi.fn().mockResolvedValue(opciones.dnisEnUso ?? []),
    correosEnUso: vi.fn().mockResolvedValue(opciones.correosEnUso ?? []),
    crearEstudianteConApoderados: vi.fn().mockResolvedValue({
      estudianteId: 'est-1',
      personaId: 'per-1',
      apoderadosNuevos: opciones.sinApoderadosNuevos
        ? []
        : [
            {
              apoderadoId: 'apo-n',
              personaId: 'per-n',
              correoAcceso: 'luis@familia.pe',
              nombres: 'Luis',
            },
          ],
    }),
  };
  const generarCredencialesPersona = vi
    .fn()
    .mockImplementation(() =>
      opciones.fallaCuenta
        ? Promise.reject(new Error('SMTP caído'))
        : Promise.resolve({ correoAcceso: 'luis@familia.pe', cuentaUsuarioId: 'c-1' }),
    );
  const servicio = new RegistrarEstudianteService(
    repositorio as never,
    {
      generarCredencialesPersona,
    } as never,
  );
  return { servicio, repositorio, generarCredencialesPersona };
}

describe('RegistrarEstudianteService.registrar', () => {
  it('CA-25: con un apoderado existente crea al estudiante y no genera cuentas', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear({
      sinApoderadosNuevos: true,
    });

    const resultado = await servicio.registrar(datos([principalExistente]));

    expect(repositorio.crearEstudianteConApoderados).toHaveBeenCalledWith({
      estudiante,
      apoderados: [principalExistente],
    });
    expect(generarCredencialesPersona).not.toHaveBeenCalled();
    expect(resultado).toEqual({
      estudianteId: 'est-1',
      personaId: 'per-1',
      apoderadosNuevos: [],
      cuentasPendientes: [],
    });
  });

  it('CA-25: sin apoderados responde 400 sin consultar ni escribir nada', async () => {
    const { servicio, repositorio } = crear();

    await expect(servicio.registrar(datos([]))).rejects.toThrow(BadRequestException);
    expect(repositorio.dnisEnUso).not.toHaveBeenCalled();
    expect(repositorio.crearEstudianteConApoderados).not.toHaveBeenCalled();
  });

  it('CA-27: sin un único principal responde 400 con la frase de la regla', async () => {
    const { servicio } = crear();

    await expect(
      servicio.registrar(datos([{ ...principalExistente, esPrincipal: false }])),
    ).rejects.toThrow('Debe haber exactamente un apoderado principal');
  });

  it('CA-25: un apoderado existente que no existe o está dado de baja responde 422 sin escribir', async () => {
    const { servicio, repositorio } = crear({ apoderadosExisten: false });

    await expect(servicio.registrar(datos([principalExistente]))).rejects.toThrow(
      UnprocessableEntityException,
    );
    expect(repositorio.apoderadosVigentesExisten).toHaveBeenCalledWith(['apo-1']);
    expect(repositorio.crearEstudianteConApoderados).not.toHaveBeenCalled();
  });

  it('CA-26: un DNI en uso, del estudiante o de un apoderado nuevo, responde 409 sin escribir', async () => {
    const { servicio, repositorio } = crear({ dnisEnUso: ['40111222'] });

    await expect(servicio.registrar(datos([principalExistente, nuevoApoderado]))).rejects.toThrow(
      ConflictException,
    );
    expect(repositorio.dnisEnUso).toHaveBeenCalledWith(['71234567', '40111222']);
    expect(repositorio.crearEstudianteConApoderados).not.toHaveBeenCalled();
  });

  it('CA-26: un correo de acceso en uso responde 409 sin escribir', async () => {
    const { servicio, repositorio } = crear({ correosEnUso: ['luis@familia.pe'] });

    await expect(servicio.registrar(datos([principalExistente, nuevoApoderado]))).rejects.toThrow(
      'El correo luis@familia.pe ya está registrado en el sistema',
    );
    expect(repositorio.correosEnUso).toHaveBeenCalledWith(['luis@familia.pe']);
    expect(repositorio.crearEstudianteConApoderados).not.toHaveBeenCalled();
  });

  it('CA-26: el correo de contacto del estudiante debe ser único: en uso responde 409 sin escribir', async () => {
    const { servicio, repositorio } = crear({ correosEnUso: ['familia@correo.com'] });

    await expect(
      servicio.registrar({
        estudiante: { ...estudiante, correo: ' Familia@Correo.com ' },
        apoderados: [principalExistente],
      }),
    ).rejects.toThrow(ConflictException);
    expect(repositorio.correosEnUso).toHaveBeenCalledWith(['familia@correo.com']);
    expect(repositorio.crearEstudianteConApoderados).not.toHaveBeenCalled();
  });

  it('CA-26: el estudiante y un apoderado nuevo no pueden compartir correo en la misma solicitud', async () => {
    const { servicio, repositorio } = crear();

    await expect(
      servicio.registrar({
        estudiante: { ...estudiante, correo: 'LUIS@familia.pe' },
        apoderados: [principalExistente, nuevoApoderado],
      }),
    ).rejects.toThrow('Dos personas nuevas no pueden tener el mismo correo');
    expect(repositorio.correosEnUso).not.toHaveBeenCalled();
    expect(repositorio.crearEstudianteConApoderados).not.toHaveBeenCalled();
  });

  it('CA-26: guarda el correo de contacto del estudiante normalizado', async () => {
    const { servicio, repositorio } = crear({ sinApoderadosNuevos: true });

    await servicio.registrar({
      estudiante: { ...estudiante, correo: ' Familia@Correo.com ' },
      apoderados: [principalExistente],
    });

    const enviado = repositorio.crearEstudianteConApoderados.mock.calls[0]![0] as {
      estudiante: { correo?: string };
    };
    expect(enviado.estudiante.correo).toBe('familia@correo.com');
  });

  it('CA-26: con un apoderado nuevo normaliza su correo y le genera la cuenta con el rol Apoderado', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear();

    await servicio.registrar(datos([principalExistente, nuevoApoderado]));

    const enviado = repositorio.crearEstudianteConApoderados.mock.calls[0]![0] as {
      apoderados: VinculoConApoderado[];
    };
    expect(enviado.apoderados[1]!.nuevo!.correoAcceso).toBe('luis@familia.pe');
    expect(generarCredencialesPersona).toHaveBeenCalledWith({
      personaId: 'per-n',
      correoAcceso: 'luis@familia.pe',
      rolNombre: Rol.APODERADO,
      nombresPersona: 'Luis',
    });
  });

  it('CA-26: si la cuenta de un apoderado nuevo falla, el alta se conserva y se informa', async () => {
    const { servicio } = crear({ fallaCuenta: true });
    const registrar = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const resultado = await servicio.registrar(datos([principalExistente, nuevoApoderado]));

    expect(resultado.estudianteId).toBe('est-1');
    expect(resultado.cuentasPendientes).toEqual(['luis@familia.pe']);
    expect(registrar).toHaveBeenCalled();
    registrar.mockRestore();
  });
});
