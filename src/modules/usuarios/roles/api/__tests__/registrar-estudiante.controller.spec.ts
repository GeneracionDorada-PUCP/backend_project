/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { type BadRequestException, RequestMethod, ValidationPipe } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import { RolesModule } from '../../roles.module.js';
import { RegistrarEstudianteDto } from '../dto/registrar-estudiante.dto.js';
import { RegistrarEstudianteController } from '../registrar-estudiante.controller.js';

const registrar = Object.getOwnPropertyDescriptor(
  RegistrarEstudianteController.prototype,
  'registrar',
)!.value as object;

const cuerpoValido = {
  estudiante: {
    nombres: 'Luis',
    apellidoPaterno: 'Pérez',
    dni: '71234567',
    fechaNacimiento: '2012-03-01',
    genero: 'Masculino',
  },
  apoderados: [
    {
      apoderadoId: '3f1c2b5e-8a4d-4e6f-9b1a-2c7d8e9f0a1b',
      parentesco: 'MADRE',
      esPrincipal: true,
    },
  ],
};

const pipe = new ValidationPipe({ transform: true, whitelist: true });
const validar = (cuerpo: unknown) =>
  pipe.transform(cuerpo, { type: 'body', metatype: RegistrarEstudianteDto });

/** Mensajes con los que el ValidationPipe rechaza el cuerpo; vacío si lo acepta. */
async function mensajes(cuerpo: unknown): Promise<string[]> {
  try {
    await validar(cuerpo);
    return [];
  } catch (error) {
    const { message } = (error as BadRequestException).getResponse() as {
      message: string | string[];
    };
    return [message].flat();
  }
}

describe('RegistrarEstudianteController (metadatos)', () => {
  it('CA-25: exige sesión y deja pasar solo al rol Administrador', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, RegistrarEstudianteController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, registrar)).toEqual([Rol.ADMINISTRADOR]);
  });

  it('CA-25: responde a POST usuarios/estudiantes', () => {
    expect(Reflect.getMetadata(PATH_METADATA, RegistrarEstudianteController)).toBe(
      'usuarios/estudiantes',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, registrar)).toBe(RequestMethod.POST);
  });

  it('CA-25: audita REGISTRAR_ESTUDIANTE con el estudiante como entidad', () => {
    const meta = Reflect.getMetadata(AUDITAR_KEY, registrar) as {
      accion: string;
      entidad: string;
      opciones?: { entidadId?: (cuerpo: unknown, respuesta: unknown) => string | undefined };
    };

    expect(meta).toMatchObject({ accion: 'REGISTRAR_ESTUDIANTE', entidad: 'estudiante' });
  });

  it('CA-25: el módulo de roles registra el controlador', () => {
    expect(Reflect.getMetadata('controllers', RolesModule)).toContain(
      RegistrarEstudianteController,
    );
  });
});

describe('RegistrarEstudianteController', () => {
  it('CA-25: delega en el servicio con el estudiante y los apoderados', async () => {
    const resultado = { estudianteId: 'est-1' };
    const servicio = { registrar: vi.fn().mockResolvedValue(resultado) };
    const controlador = new RegistrarEstudianteController(servicio as never);
    const cuerpo = (await validar(cuerpoValido)) as RegistrarEstudianteDto;

    const respuesta = await controlador.registrar(cuerpo);

    expect(respuesta).toBe(resultado);
    expect(servicio.registrar).toHaveBeenCalledWith({
      estudiante: cuerpo.estudiante,
      apoderados: cuerpo.apoderados,
    });
  });
});

describe('RegistrarEstudianteDto (ValidationPipe real)', () => {
  it('CA-25: acepta un cuerpo válido y convierte la fecha', async () => {
    const cuerpo = (await validar(cuerpoValido)) as RegistrarEstudianteDto;

    expect(cuerpo.estudiante.fechaNacimiento).toEqual(new Date('2012-03-01'));
  });

  it('CA-25: el género del estudiante y el DNI de 8 dígitos son obligatorios', async () => {
    const sinGenero = { ...cuerpoValido, estudiante: { ...cuerpoValido.estudiante, genero: '' } };
    const dniCorto = { ...cuerpoValido, estudiante: { ...cuerpoValido.estudiante, dni: '123' } };

    expect(await mensajes(sinGenero)).toEqual(
      expect.arrayContaining([expect.stringContaining('El género es obligatorio')]),
    );
    expect(await mensajes(dniCorto)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('El DNI debe contener exactamente 8 dígitos'),
      ]),
    );
  });

  it('CA-26: un apoderado nuevo exige correo de acceso válido', async () => {
    const nuevo = {
      nombres: 'Luis',
      apellidoPaterno: 'Torres',
      dni: '40111222',
      fechaNacimiento: '1980-01-01',
    };
    const sinCorreo = {
      ...cuerpoValido,
      apoderados: [{ nuevo, parentesco: 'PADRE', esPrincipal: true }],
    };
    const conCorreo = {
      ...cuerpoValido,
      apoderados: [
        {
          nuevo: { ...nuevo, correoAcceso: 'luis@familia.pe' },
          parentesco: 'PADRE',
          esPrincipal: true,
        },
      ],
    };

    expect(await mensajes(sinCorreo)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('El correo de acceso no tiene un formato válido'),
      ]),
    );
    expect(await mensajes(conCorreo)).toEqual([]);
  });

  it('CA-27: rechaza un parentesco inválido y un esPrincipal que no es booleano', async () => {
    const apoderado = cuerpoValido.apoderados[0]!;

    expect(
      await mensajes({ ...cuerpoValido, apoderados: [{ ...apoderado, parentesco: 'PRIMO' }] }),
    ).toEqual(expect.arrayContaining([expect.stringContaining('El parentesco no es válido')]));
    expect(
      await mensajes({ ...cuerpoValido, apoderados: [{ ...apoderado, esPrincipal: 'si' }] }),
    ).toEqual(
      expect.arrayContaining([expect.stringContaining('esPrincipal debe ser verdadero o falso')]),
    );
  });

  it('CA-25: rechaza más de seis apoderados', async () => {
    const apoderado = cuerpoValido.apoderados[0]!;

    expect(
      await mensajes({ ...cuerpoValido, apoderados: Array.from({ length: 7 }, () => apoderado) }),
    ).toContain('Un estudiante admite como máximo 6 apoderados');
  });
});
