/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { BadRequestException, RequestMethod, ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import { RolesModule } from '../../roles.module.js';
import { ActualizarPersonaDto } from '../dto/actualizar-persona.dto.js';
import { PersonasDatosController } from '../personas-datos.controller.js';

describe('PersonasDatosController (metadatos)', () => {
  const actualizar = Object.getOwnPropertyDescriptor(
    PersonasDatosController.prototype,
    'actualizar',
  )!.value as object;

  it('CA-23: exige sesión y deja pasar solo al rol Administrador', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, PersonasDatosController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, actualizar)).toEqual([Rol.ADMINISTRADOR]);
  });

  it('CA-23: responde a PATCH usuarios/personas/:personaId', () => {
    expect(Reflect.getMetadata(PATH_METADATA, PersonasDatosController)).toBe('usuarios/personas');
    expect(Reflect.getMetadata(PATH_METADATA, actualizar)).toBe(':personaId');
    expect(Reflect.getMetadata(METHOD_METADATA, actualizar)).toBe(RequestMethod.PATCH);
  });

  it('CA-23: audita MODIFICAR_PERSONA sobre la entidad persona', () => {
    const meta = Reflect.getMetadata(AUDITAR_KEY, actualizar) as {
      accion: string;
      entidad: string;
    };

    expect(meta).toMatchObject({ accion: 'MODIFICAR_PERSONA', entidad: 'persona' });
  });

  it('CA-23: el módulo de roles registra el controlador', () => {
    expect(Reflect.getMetadata('controllers', RolesModule)).toContain(PersonasDatosController);
  });
});

describe('PersonasDatosController', () => {
  it('CA-23: delega en el servicio con la persona de la ruta y el cuerpo', async () => {
    const ficha = { personaId: 'persona-1' };
    const servicio = { actualizar: vi.fn().mockResolvedValue(ficha) };
    const controlador = new PersonasDatosController(servicio as never);
    const cuerpo = plainToInstance(ActualizarPersonaDto, { telefono: '987654321' });

    const respuesta = await controlador.actualizar('persona-1', cuerpo);

    expect(respuesta).toBe(ficha);
    expect(servicio.actualizar).toHaveBeenCalledWith('persona-1', cuerpo);
  });
});

describe('ActualizarPersonaDto', () => {
  /** Valida como el `ValidationPipe` global (whitelist), que ya no deja pasar en silencio lo no declarado. */
  async function errores(entrada: object): Promise<string[]> {
    const resultado = await validate(plainToInstance(ActualizarPersonaDto, entrada), {
      whitelist: true,
    });
    return resultado.map((e) => e.property);
  }

  it('CA-23: acepta un cuerpo con todos los campos y uno con solo algunos', async () => {
    expect(
      await errores({
        nombres: 'Ana María',
        apellidoPaterno: 'Quispe',
        apellidoMaterno: 'Rojas',
        fechaNacimiento: '1985-05-12',
        genero: 'Femenino',
        telefono: '987654321',
        direccion: 'Av. Universitaria 1801',
      }),
    ).toEqual([]);
    expect(await errores({ telefono: '987654321' })).toEqual([]);
    expect(await errores({})).toEqual([]);
  });

  it('CA-23: convierte la fecha de nacimiento a fecha y recorta los textos', () => {
    const dto = plainToInstance(ActualizarPersonaDto, {
      fechaNacimiento: '1985-05-12',
      nombres: '  Ana ',
    });

    expect(dto.fechaNacimiento).toEqual(new Date('1985-05-12'));
    expect(dto.nombres).toBe('Ana');
  });

  it('CA-23: los textos opcionales en blanco se guardan como null para poder borrarlos', () => {
    const dto = plainToInstance(ActualizarPersonaDto, {
      apellidoMaterno: ' ',
      telefono: '',
      direccion: '   ',
    });

    expect(dto).toMatchObject({ apellidoMaterno: null, telefono: null, direccion: null });
  });

  it('CA-38: acepta un correoAcceso con formato válido y rechaza uno mal escrito', async () => {
    expect(await errores({ nombres: 'Ana', correoAcceso: 'otro@colegio.edu.pe' })).toEqual([]);
    expect(await errores({ nombres: 'Ana', correoAcceso: 'otro' })).toEqual(['correoAcceso']);
  });

  it('CA-23: acepta un DNI de 8 dígitos y lo recorta', async () => {
    const dto = plainToInstance(ActualizarPersonaDto, { dni: ' 87654321 ' });

    expect(await errores({ dni: ' 87654321 ' })).toEqual([]);
    expect(dto.dni).toBe('87654321');
  });

  it.each(['1234567', '123456789', '1234567a', '12 45678'])(
    'CA-23: rechaza el DNI %j (deben ser exactamente 8 dígitos)',
    async (dni) => {
      expect(await errores({ dni })).toEqual(['dni']);
    },
  );

  it.each([
    ['nombres en blanco', { nombres: '   ' }, 'nombres'],
    ['nombres de más de 100 caracteres', { nombres: 'a'.repeat(101) }, 'nombres'],
    ['apellido paterno vacío', { apellidoPaterno: '' }, 'apellidoPaterno'],
    ['apellido materno de más de 100', { apellidoMaterno: 'a'.repeat(101) }, 'apellidoMaterno'],
    ['género vacío', { genero: '' }, 'genero'],
    ['género de más de 20', { genero: 'a'.repeat(21) }, 'genero'],
    ['teléfono de más de 20', { telefono: '9'.repeat(21) }, 'telefono'],
    ['dirección de más de 200', { direccion: 'a'.repeat(201) }, 'direccion'],
    ['nombres que no son texto', { nombres: 5 }, 'nombres'],
  ])('CA-23: rechaza %s', async (_caso, cuerpo, campo) => {
    expect(await errores(cuerpo)).toEqual([campo]);
  });

  it.each([['no es una fecha'], [''], ['2999-01-01']])(
    'CA-23: rechaza la fecha de nacimiento «%s»',
    async (fechaNacimiento) => {
      expect(await errores({ fechaNacimiento })).toEqual(['fechaNacimiento']);
    },
  );

  it.each([
    ['nombres', 'nombres'],
    ['apellidoPaterno', 'apellidoPaterno'],
    ['fechaNacimiento', 'fechaNacimiento'],
    ['genero', 'genero'],
    ['dni', 'dni'],
    ['correoAcceso', 'correoAcceso'],
  ])(
    'CA-23: rechaza %s enviado como null (las columnas no admiten null o no se editan)',
    async (campo) => {
      expect(await errores({ [campo]: null })).toEqual([campo]);
    },
  );

  it.each(['nombres', 'apellidoPaterno', 'genero', 'dni', 'correoAcceso'])(
    'CA-23: rechaza %s enviado como cadena vacía',
    async (campo) => {
      expect(await errores({ [campo]: '' })).toEqual([campo]);
    },
  );

  it.each(['apellidoMaterno', 'telefono', 'direccion'])(
    'CA-23: acepta %s en null para borrar el dato',
    async (campo) => {
      expect(await errores({ [campo]: null })).toEqual([]);
    },
  );
});

describe('ActualizarPersonaDto con el ValidationPipe real (como en main.ts)', () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true });
  const metadatos = { type: 'body', metatype: ActualizarPersonaDto } as const;

  it.each([
    ['dni en null', { dni: null }],
    ['dni vacío', { dni: '' }],
    ['correoAcceso mal escrito', { correoAcceso: 'otro' }],
    ['correoAcceso en null', { correoAcceso: null }],
    ['correoAcceso vacío', { correoAcceso: '' }],
  ])('CA-23: responde 400 si llega %s', async (_caso, cuerpo) => {
    await expect(pipe.transform({ nombres: 'Ana', ...cuerpo }, metadatos)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('CA-23: deja pasar un DNI de 8 dígitos', async () => {
    const dto = (await pipe.transform({ dni: '87654321' }, metadatos)) as ActualizarPersonaDto;

    expect(dto.dni).toBe('87654321');
  });

  it('CA-38: deja pasar un correoAcceso válido y lo recorta', async () => {
    const dto = (await pipe.transform(
      { correoAcceso: ' Otro@Colegio.edu.pe ' },
      metadatos,
    )) as ActualizarPersonaDto;

    expect(dto.correoAcceso).toBe('Otro@Colegio.edu.pe');
  });

  it('CA-23: deja pasar un cuerpo sin dni ni correoAcceso', async () => {
    const dto = (await pipe.transform({ nombres: ' Ana ' }, metadatos)) as ActualizarPersonaDto;

    expect(dto).toBeInstanceOf(ActualizarPersonaDto);
    expect(dto.nombres).toBe('Ana');
  });
});

describe('ActualizarPersonaDto (fecha de nacimiento estrictamente pasada, hora de Lima)', () => {
  // 16-nov-2026 22:00 en Lima = 17-nov-2026 03:00 UTC: en UTC ya es «mañana», en Lima aún es hoy.
  const AHORA = new Date('2026-11-17T03:00:00.000Z');

  afterEach(() => {
    vi.useRealTimers();
  });

  async function erroresConFecha(fechaNacimiento: string): Promise<string[]> {
    vi.useFakeTimers({ toFake: ['Date'], now: AHORA });
    const resultado = await validate(plainToInstance(ActualizarPersonaDto, { fechaNacimiento }), {
      whitelist: true,
    });
    return resultado.map((e) => e.property);
  }

  it('CA-23: la fecha de ayer en Lima es válida', async () => {
    expect(await erroresConFecha('2026-11-15')).toEqual([]);
  });

  it('CA-23: la fecha de hoy en Lima es rechazada', async () => {
    expect(await erroresConFecha('2026-11-16')).toEqual(['fechaNacimiento']);
  });

  it('CA-23: la fecha de mañana en Lima es rechazada aunque en UTC ya sea hoy', async () => {
    expect(await erroresConFecha('2026-11-17')).toEqual(['fechaNacimiento']);
  });
});
