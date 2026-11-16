/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { RequestMethod } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import { CodigoAdvertencia } from '../../dominio/tipos/roles.types.js';
import { RolesModule } from '../../roles.module.js';
import { RegistrarPersonaDto } from '../dto/registrar-persona.dto.js';
import { RegistrarPersonaController } from '../registrar-persona.controller.js';

const CURSO_1 = '3f1c2b5e-8a4d-4e6f-9b1a-2c7d8e9f0a1b';
const CURSO_2 = '7a9d4c3b-1e2f-4a5b-8c6d-0f1e2d3c4b5a';

const VALIDO = {
  nombres: 'Ana María',
  apellidoPaterno: 'Quispe',
  apellidoMaterno: 'Rojas',
  dni: '12345678',
  fechaNacimiento: '1985-05-12',
  genero: 'Femenino',
  telefono: '987654321',
  direccion: 'Av. Universitaria 1801',
  correoAcceso: 'ana@colegio.edu.pe',
  roles: [Rol.ADMINISTRADOR],
};

describe('RegistrarPersonaController (metadatos)', () => {
  const registrar = Object.getOwnPropertyDescriptor(
    RegistrarPersonaController.prototype,
    'registrar',
  )!.value as object;

  it('CA-11: exige sesión y deja pasar solo al rol Administrador', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, RegistrarPersonaController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, registrar)).toEqual([Rol.ADMINISTRADOR]);
  });

  it('CA-21: responde a POST usuarios/personas', () => {
    expect(Reflect.getMetadata(PATH_METADATA, RegistrarPersonaController)).toBe(
      'usuarios/personas',
    );
    expect(Reflect.getMetadata(METHOD_METADATA, registrar)).toBe(RequestMethod.POST);
  });

  it('CA-14: audita REGISTRAR_PERSONA tomando el id de la persona de la respuesta', () => {
    const meta = Reflect.getMetadata(AUDITAR_KEY, registrar) as {
      accion: string;
      entidad: string;
      entidadId: (solicitud: unknown, respuesta: unknown) => unknown;
    };

    expect(meta.accion).toBe('REGISTRAR_PERSONA');
    expect(meta.entidad).toBe('persona');
    expect(meta.entidadId({}, { personaId: 'persona-1' })).toBe('persona-1');
  });

  it('CA-21: el módulo ya no publica la ruta anterior usuarios/personal-administrativo', () => {
    const controladores = Reflect.getMetadata('controllers', RolesModule) as object[];
    const rutas = controladores.map((c) => Reflect.getMetadata(PATH_METADATA, c) as string);

    expect(rutas).toContain('usuarios/personas');
    expect(rutas).not.toContain('usuarios/personal-administrativo');
  });
});

describe('RegistrarPersonaController', () => {
  it('CA-21: registra con los datos del cuerpo y la cuenta de quien actúa', async () => {
    const registrado = {
      personaId: 'p1',
      cuentaId: 'c1',
      correoAcceso: 'ana@colegio.edu.pe',
      advertencias: [CodigoAdvertencia.VARIOS_DIRECTORES],
      perfilesActivados: [],
    };
    const servicio = { registrar: vi.fn().mockResolvedValue(registrado) };
    const controlador = new RegistrarPersonaController(servicio as never);
    const cuerpo = plainToInstance(RegistrarPersonaDto, VALIDO);

    const respuesta = await controlador.registrar(cuerpo, 'cuenta-actor');

    expect(respuesta).toBe(registrado);
    expect(servicio.registrar).toHaveBeenCalledWith(cuerpo, 'cuenta-actor');
  });
});

describe('RegistrarPersonaDto', () => {
  async function errores(entrada: object): Promise<string[]> {
    const resultado = await validate(plainToInstance(RegistrarPersonaDto, entrada));
    return resultado.map((e) => e.property);
  }

  it('CA-21: acepta un cuerpo completo y uno con solo los campos obligatorios', async () => {
    expect(
      await errores({ ...VALIDO, roles: [Rol.DOCENTE], cursosIds: [CURSO_1, CURSO_2] }),
    ).toEqual([]);
    expect(
      await errores({
        nombres: 'Ana',
        apellidoPaterno: 'Quispe',
        dni: '12345678',
        fechaNacimiento: '1985-05-12',
        genero: 'Femenino',
        correoAcceso: 'ana@colegio.edu.pe',
        roles: [Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE, Rol.APODERADO],
      }),
    ).toEqual([]);
  });

  it('CA-21: convierte la fecha de nacimiento de texto AAAA-MM-DD a fecha', () => {
    const dto = plainToInstance(RegistrarPersonaDto, VALIDO);
    expect(dto.fechaNacimiento).toEqual(new Date('1985-05-12'));
  });

  it.each([
    ['roles ausente', { roles: undefined }],
    ['roles vacío', { roles: [] }],
    ['Estudiante', { roles: [Rol.ESTUDIANTE] }],
    ['Tutor', { roles: [Rol.ADMINISTRADOR, Rol.TUTOR] }],
    ['un rol repetido', { roles: [Rol.DIRECTOR, Rol.DIRECTOR] }],
    ['un rol desconocido', { roles: ['Conserje'] }],
    [
      'más de cuatro roles',
      { roles: [Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE, Rol.APODERADO, Rol.DOCENTE] },
    ],
  ])('CA-21: rechaza roles con %s', async (_caso, parcial) => {
    expect(await errores({ ...VALIDO, ...parcial })).toEqual(['roles']);
  });

  it.each([
    ['con un elemento que no es UUID', { cursosIds: ['no-es-uuid'] }],
    ['repetidos', { cursosIds: [CURSO_1, CURSO_1] }],
    ['que no es un arreglo', { cursosIds: CURSO_1 }],
  ])('CA-22: rechaza cursosIds %s', async (_caso, parcial) => {
    expect(await errores({ ...VALIDO, roles: [Rol.DOCENTE], ...parcial })).toEqual(['cursosIds']);
  });

  it.each([
    ['con 7 dígitos', '1234567'],
    ['con 9 dígitos', '123456789'],
    ['con letras', '1234567a'],
  ])('CA-21: rechaza un DNI %s', async (_caso, dni) => {
    expect(await errores({ ...VALIDO, dni })).toEqual(['dni']);
  });

  it('CA-21: rechaza un correo de acceso inválido', async () => {
    expect(await errores({ ...VALIDO, correoAcceso: 'ana' })).toEqual(['correoAcceso']);
  });

  it.each([['no es una fecha'], ['']])(
    'CA-21: rechaza la fecha de nacimiento «%s»',
    async (fechaNacimiento) => {
      expect(await errores({ ...VALIDO, fechaNacimiento })).toEqual(['fechaNacimiento']);
    },
  );

  it('CA-21: exige nombres, apellido paterno y género', async () => {
    const mal = { ...VALIDO, nombres: '', apellidoPaterno: '', genero: '' };
    expect((await errores(mal)).sort()).toEqual(['apellidoPaterno', 'genero', 'nombres']);
  });

  describe('estudiantesACargo', () => {
    const nuevo = {
      nombres: 'Ana',
      apellidoPaterno: 'Pérez',
      dni: '71234568',
      fechaNacimiento: '2012-03-01',
      genero: 'Femenino',
    };

    it('CA-28: acepta estudiantes existentes y nuevos con su parentesco y convierte la fecha', async () => {
      const cuerpo = plainToInstance(RegistrarPersonaDto, {
        ...VALIDO,
        roles: [Rol.APODERADO],
        estudiantesACargo: [
          { estudianteId: CURSO_1, parentesco: 'PADRE', esPrincipal: false },
          { nuevo, parentesco: 'MADRE', esPrincipal: true },
        ],
      });

      expect(await validate(cuerpo)).toEqual([]);
      expect(cuerpo.estudiantesACargo![1]!.nuevo!.fechaNacimiento).toEqual(new Date('2012-03-01'));
    });

    it('CA-28: rechaza un parentesco inválido, un estudiante nuevo sin género o un id que no es UUID', async () => {
      const mal = plainToInstance(RegistrarPersonaDto, {
        ...VALIDO,
        roles: [Rol.APODERADO],
        estudiantesACargo: [
          { estudianteId: 'no-uuid', parentesco: 'PRIMO', esPrincipal: false },
          { nuevo: { ...nuevo, genero: '' }, parentesco: 'MADRE', esPrincipal: true },
        ],
      });

      const resultado = await validate(mal);

      expect(resultado.map((e) => e.property)).toEqual(['estudiantesACargo']);
    });
  });
});
