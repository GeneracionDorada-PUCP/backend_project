/**
 * @description Pruebas del alta unificada de una persona: orden de las operaciones, rechazos previos,
 * roles y perfiles que quedan según la combinación pedida, compensación si falla la generación de
 * credenciales y advertencias sobre el Director.
 */
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import type { AutenticacionService } from '../../../../autenticacion/aplicacion/autenticacion.service.js';
import { RepositorioPersonas } from '../../dominio/puertos/repositorio-personas.js';
import {
  RepositorioRoles,
  type CambioDeRoles,
  type EstadoPersonaRoles,
} from '../../dominio/puertos/repositorio-roles.js';
import type { RepositorioVinculos } from '../../../vinculos/dominio/puertos/repositorio-vinculos.js';
import { CodigoAdvertencia } from '../../dominio/tipos/roles.types.js';
import type { VinculoConEstudiante } from '../../../vinculos/dominio/tipos/vinculos.types.js';
import {
  RegistrarPersonaService,
  type DatosPersonaARegistrar,
  type RolRegistrable,
} from '../registrar-persona.service.js';

const ACTOR = 'cuenta-actor';
const CURSO_1 = '3f1c2b5e-8a4d-4e6f-9b1a-2c7d8e9f0a1b';
const CURSO_2 = '7a9d4c3b-1e2f-4a5b-8c6d-0f1e2d3c4b5a';

function datos(parcial: Partial<DatosPersonaARegistrar> = {}): DatosPersonaARegistrar {
  return {
    nombres: 'Ana María',
    apellidoPaterno: 'Quispe',
    apellidoMaterno: 'Rojas',
    dni: '12345678',
    fechaNacimiento: new Date('1985-05-12'),
    genero: 'Femenino',
    telefono: '987654321',
    direccion: 'Av. Universitaria 1801',
    correoAcceso: 'Ana@Colegio.edu.pe',
    roles: [Rol.ADMINISTRADOR],
    ...parcial,
  };
}

function estadoCreado(directoresActivosOtros: number): EstadoPersonaRoles {
  return {
    personaId: 'persona-1',
    nombre: 'Ana María Quispe Rojas',
    cuentaId: 'cuenta-1',
    correoAcceso: 'ana@colegio.edu.pe',
    estadoCuenta: 'PENDIENTE',
    cursosAnteriores: [],
    contexto: {
      actorEsLaPersona: false,
      rolesActuales: [Rol.ADMINISTRADOR],
      tienePerfilDocente: false,
      tienePerfilApoderado: false,
      tienePerfilEstudiante: false,
      esTutorVigente: false,
      estudiantesSoloConEsteApoderado: 0,
      clasesAsignadasVigentes: 0,
      administradoresActivosOtros: 1,
      directoresActivosOtros,
    },
  };
}

interface Opciones {
  dniExiste?: boolean;
  correoEnUso?: boolean;
  directoresOtros?: number;
  fallaCredenciales?: Error;
  fallaAplicarRoles?: Error;
  fallaValidarCursos?: Error;
  estudiantesExisten?: boolean;
  dnisEnUso?: string[];
  correosEnUso?: string[];
}

/** Dobles en memoria del puerto y de la autenticación; `orden` registra la secuencia de llamadas. */
function crear(opciones: Opciones = {}) {
  const orden: string[] = [];
  const anotar = <T>(paso: string, valor: T) =>
    vi.fn().mockImplementation(() => {
      orden.push(paso);
      return Promise.resolve(valor);
    });
  const repositorio = {
    existePersonaConDni: anotar('dni', opciones.dniExiste ?? false),
    correoDeAccesoEnUso: anotar('correo', opciones.correoEnUso ?? false),
    crearPersona: anotar('crearPersona', { id: 'persona-1' }),
    eliminarPersona: anotar('eliminarPersona', undefined),
    aplicarRoles: vi.fn().mockImplementation(() => {
      orden.push('aplicarRoles');
      return opciones.fallaAplicarRoles
        ? Promise.reject(opciones.fallaAplicarRoles)
        : Promise.resolve();
    }),
    validarCursos: vi.fn().mockImplementation(() => {
      orden.push('validarCursos');
      return opciones.fallaValidarCursos
        ? Promise.reject(opciones.fallaValidarCursos)
        : Promise.resolve();
    }),
    contextoDePersona: anotar('contexto', estadoCreado(opciones.directoresOtros ?? 0)),
  };
  const generarCredencialesPersona = vi.fn().mockImplementation(() => {
    orden.push('credenciales');
    return opciones.fallaCredenciales
      ? Promise.reject(opciones.fallaCredenciales)
      : Promise.resolve({
          mensaje: 'ok',
          correoAcceso: 'ana@colegio.edu.pe',
          cuentaUsuarioId: 'cuenta-1',
        });
  });
  const autenticacion = { generarCredencialesPersona } as unknown as AutenticacionService;
  const vinculos = {
    estudiantesVigentesExisten: vi.fn().mockResolvedValue(opciones.estudiantesExisten ?? true),
    dnisEnUso: vi.fn().mockResolvedValue(opciones.dnisEnUso ?? []),
    correosEnUso: vi.fn().mockResolvedValue(opciones.correosEnUso ?? []),
    vincularEstudiantes: anotar('vincular', { estudiantesCreados: 1, estudiantesVinculados: 1 }),
  };
  const servicio = new RegistrarPersonaService(
    repositorio as unknown as RepositorioRoles,
    repositorio as unknown as RepositorioPersonas,
    autenticacion,
    vinculos as unknown as RepositorioVinculos,
  );
  return { servicio, repositorio, generarCredencialesPersona, orden, vinculos };
}

describe('RegistrarPersonaService.registrar', () => {
  it('CA-21: con solo Administrador crea la persona con el correo de acceso como correo y la cuenta con ese rol', async () => {
    const { servicio, repositorio, generarCredencialesPersona, orden } = crear({
      directoresOtros: 1,
    });

    const resultado = await servicio.registrar(datos(), ACTOR);

    expect(repositorio.crearPersona).toHaveBeenCalledWith({
      nombres: 'Ana María',
      apellidoPaterno: 'Quispe',
      apellidoMaterno: 'Rojas',
      dni: '12345678',
      fechaNacimiento: new Date('1985-05-12'),
      genero: 'Femenino',
      telefono: '987654321',
      direccion: 'Av. Universitaria 1801',
      correo: 'ana@colegio.edu.pe',
    });
    expect(generarCredencialesPersona).toHaveBeenCalledWith({
      personaId: 'persona-1',
      correoAcceso: 'ana@colegio.edu.pe',
      rolNombre: Rol.ADMINISTRADOR,
      nombresPersona: 'Ana María',
    });
    expect(repositorio.aplicarRoles).not.toHaveBeenCalled();
    expect(orden.slice(0, 4)).toEqual(['dni', 'correo', 'crearPersona', 'credenciales']);
    expect(resultado).toEqual({
      personaId: 'persona-1',
      cuentaId: 'cuenta-1',
      correoAcceso: 'ana@colegio.edu.pe',
      advertencias: [],
      perfilesActivados: [],
    });
  });

  it('CA-21: con Docente la cuenta nace con ese rol y el perfil se crea con los cursos elegidos', async () => {
    const { servicio, repositorio, generarCredencialesPersona, orden } = crear();

    const resultado = await servicio.registrar(
      datos({ roles: [Rol.DOCENTE], cursosIds: [CURSO_1, CURSO_2] }),
      ACTOR,
    );

    expect(generarCredencialesPersona).toHaveBeenCalledWith(
      expect.objectContaining({ rolNombre: Rol.DOCENTE }),
    );
    expect(repositorio.aplicarRoles).toHaveBeenCalledWith('cuenta-1', 'persona-1', {
      agregar: [],
      quitar: [],
      perfilesAActivar: [Rol.DOCENTE],
      perfilesADarDeBaja: [],
      cursosIds: [CURSO_1, CURSO_2],
    });
    expect(orden.indexOf('aplicarRoles')).toBeGreaterThan(orden.indexOf('credenciales'));
    expect(resultado.perfilesActivados).toEqual([Rol.DOCENTE]);
  });

  it('CA-21: con Docente sin cursosIds crea el perfil sin cursos', async () => {
    const { servicio, repositorio } = crear();

    await servicio.registrar(datos({ roles: [Rol.DOCENTE] }), ACTOR);

    expect(repositorio.aplicarRoles).toHaveBeenCalledWith(
      'cuenta-1',
      'persona-1',
      expect.objectContaining({ perfilesAActivar: [Rol.DOCENTE], cursosIds: [] }),
    );
  });

  it('CA-21: con Apoderado la cuenta nace con ese rol y se crea el perfil de apoderado', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear();

    const resultado = await servicio.registrar(datos({ roles: [Rol.APODERADO] }), ACTOR);

    expect(generarCredencialesPersona).toHaveBeenCalledWith(
      expect.objectContaining({ rolNombre: Rol.APODERADO }),
    );
    expect(repositorio.aplicarRoles).toHaveBeenCalledWith('cuenta-1', 'persona-1', {
      agregar: [],
      quitar: [],
      perfilesAActivar: [Rol.APODERADO],
      perfilesADarDeBaja: [],
      cursosIds: [],
    });
    expect(resultado.perfilesActivados).toEqual([Rol.APODERADO]);
  });

  it('CA-21: con Docente y Apoderado crea ambos perfiles y agrega solo el segundo rol', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear();

    const resultado = await servicio.registrar(
      datos({ roles: [Rol.DOCENTE, Rol.APODERADO], cursosIds: [CURSO_1] }),
      ACTOR,
    );

    expect(generarCredencialesPersona).toHaveBeenCalledWith(
      expect.objectContaining({ rolNombre: Rol.DOCENTE }),
    );
    expect(repositorio.aplicarRoles).toHaveBeenCalledTimes(1);
    expect(repositorio.aplicarRoles).toHaveBeenCalledWith('cuenta-1', 'persona-1', {
      agregar: [Rol.APODERADO],
      quitar: [],
      perfilesAActivar: [Rol.DOCENTE, Rol.APODERADO],
      perfilesADarDeBaja: [],
      cursosIds: [CURSO_1],
    });
    expect(resultado.perfilesActivados).toEqual([Rol.DOCENTE, Rol.APODERADO]);
  });

  it('CA-21: con dos roles administrativos agrega el segundo sin perfiles', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear();

    const resultado = await servicio.registrar(
      datos({ roles: [Rol.ADMINISTRADOR, Rol.DIRECTOR] }),
      ACTOR,
    );

    expect(generarCredencialesPersona).toHaveBeenCalledWith(
      expect.objectContaining({ rolNombre: Rol.ADMINISTRADOR }),
    );
    expect(repositorio.aplicarRoles).toHaveBeenCalledWith('cuenta-1', 'persona-1', {
      agregar: [Rol.DIRECTOR],
      quitar: [],
      perfilesAActivar: [],
      perfilesADarDeBaja: [],
      cursosIds: [],
    });
    expect(resultado.perfilesActivados).toEqual([]);
  });

  it('CA-21: con un rol administrativo primero y Docente después, el perfil de docente se activa igual', async () => {
    const { servicio, repositorio } = crear();

    await servicio.registrar(
      datos({ roles: [Rol.ADMINISTRADOR, Rol.DOCENTE], cursosIds: [CURSO_1] }),
      ACTOR,
    );

    expect(repositorio.aplicarRoles).toHaveBeenCalledWith('cuenta-1', 'persona-1', {
      agregar: [Rol.DOCENTE],
      quitar: [],
      perfilesAActivar: [Rol.DOCENTE],
      perfilesADarDeBaja: [],
      cursosIds: [CURSO_1],
    });
  });

  /** Todas las combinaciones no vacías de los cuatro roles registrables, en el orden en que se piden. */
  const ROLES: RolRegistrable[] = [Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE, Rol.APODERADO];
  const combinaciones = Array.from({ length: 15 }, (_, i) => i + 1).map((mascara) => [
    ROLES.filter((_, bit) => (mascara >> bit) & 1),
  ]);

  it.each(combinaciones)(
    'CA-21: en la combinación %j la cuenta termina con exactamente esos roles y los perfiles que corresponden',
    async (roles) => {
      const { servicio, repositorio, generarCredencialesPersona } = crear();
      const conDocente = roles.includes(Rol.DOCENTE);

      const resultado = await servicio.registrar(
        datos({ roles, cursosIds: conDocente ? [CURSO_1] : undefined }),
        ACTOR,
      );

      const rolDeLaCuenta = (generarCredencialesPersona.mock.calls[0] as [{ rolNombre: string }])[0]
        .rolNombre;
      const cambio = repositorio.aplicarRoles.mock.calls[0]?.[2] as CambioDeRoles | undefined;
      expect([rolDeLaCuenta, ...(cambio?.agregar ?? [])]).toEqual(roles);
      const perfiles = roles.filter((rol) => rol === Rol.DOCENTE || rol === Rol.APODERADO);
      expect(cambio?.perfilesAActivar ?? []).toEqual(perfiles);
      expect(resultado.perfilesActivados).toEqual(perfiles);
      expect(cambio?.quitar ?? []).toEqual([]);
      expect(cambio?.cursosIds ?? []).toEqual(conDocente ? [CURSO_1] : []);
      // Solo se llama a aplicarRoles si hay algo más que el primer rol sin perfil.
      expect(repositorio.aplicarRoles).toHaveBeenCalledTimes(
        roles.length > 1 || perfiles.length > 0 ? 1 : 0,
      );
    },
  );

  it('CA-22: cursosIds sin el rol Docente lanza 400 sin crear nada', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear();

    await expect(
      servicio.registrar(datos({ roles: [Rol.ADMINISTRADOR], cursosIds: [CURSO_1] }), ACTOR),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(repositorio.existePersonaConDni).not.toHaveBeenCalled();
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
    expect(generarCredencialesPersona).not.toHaveBeenCalled();
  });

  it('CA-22: cursosIds vacío sin el rol Docente se acepta', async () => {
    const { servicio } = crear();

    await expect(
      servicio.registrar(datos({ roles: [Rol.ADMINISTRADOR], cursosIds: [] }), ACTOR),
    ).resolves.toMatchObject({ perfilesActivados: [] });
  });

  it('CA-13: si ya había un Director y se registra otro, devuelve VARIOS_DIRECTORES', async () => {
    const { servicio, repositorio } = crear({ directoresOtros: 1 });

    const resultado = await servicio.registrar(datos({ roles: [Rol.DIRECTOR] }), ACTOR);

    expect(repositorio.contextoDePersona).toHaveBeenCalledWith('persona-1', ACTOR);
    expect(resultado.advertencias).toEqual([CodigoAdvertencia.VARIOS_DIRECTORES]);
  });

  it('CA-13: si no queda ningún Director, devuelve SIN_DIRECTOR', async () => {
    const { servicio } = crear({ directoresOtros: 0 });

    const resultado = await servicio.registrar(datos({ roles: [Rol.ADMINISTRADOR] }), ACTOR);

    expect(resultado.advertencias).toEqual([CodigoAdvertencia.SIN_DIRECTOR]);
  });

  it('CA-22: DNI de una persona ya existente lanza ConflictException sin crear nada', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear({ dniExiste: true });

    await expect(servicio.registrar(datos(), ACTOR)).rejects.toBeInstanceOf(ConflictException);

    expect(repositorio.existePersonaConDni).toHaveBeenCalledWith('12345678');
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
    expect(generarCredencialesPersona).not.toHaveBeenCalled();
    expect(repositorio.aplicarRoles).not.toHaveBeenCalled();
  });

  it('CA-22: correo de acceso en uso lanza ConflictException sin crear nada', async () => {
    const { servicio, repositorio, generarCredencialesPersona } = crear({ correoEnUso: true });

    await expect(servicio.registrar(datos(), ACTOR)).rejects.toBeInstanceOf(ConflictException);

    expect(repositorio.correoDeAccesoEnUso).toHaveBeenCalledWith('ana@colegio.edu.pe');
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
    expect(generarCredencialesPersona).not.toHaveBeenCalled();
  });

  it('CA-22: si falla la generación de credenciales, elimina la persona creada y relanza el error original', async () => {
    const original = new InternalServerErrorException("Rol 'Director' no configurado");
    const { servicio, repositorio } = crear({ fallaCredenciales: original });

    const error = await servicio.registrar(datos(), ACTOR).catch((e: unknown) => e);

    expect(error).toBe(original);
    expect(repositorio.eliminarPersona).toHaveBeenCalledWith('persona-1');
    expect(repositorio.aplicarRoles).not.toHaveBeenCalled();
  });

  it('CA-22: si la compensación también falla, relanza igualmente el error original', async () => {
    const original = new ConflictException('El correo de acceso ya está registrado en el sistema');
    const { servicio, repositorio } = crear({ fallaCredenciales: original });
    repositorio.eliminarPersona.mockRejectedValue(new Error('sin conexión'));
    const registro = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const error = await servicio.registrar(datos(), ACTOR).catch((e: unknown) => e);

    expect(error).toBe(original);
    expect(registro).toHaveBeenCalledTimes(1);
    registro.mockRestore();
  });

  it('CA-22: si falla el segundo paso por una carrera con la cuenta ya creada, el error sube y no se elimina nada', async () => {
    const original = new ConflictException('código de docente repetido');
    const { servicio, repositorio } = crear({ fallaAplicarRoles: original });

    const error = await servicio
      .registrar(datos({ roles: [Rol.DOCENTE] }), ACTOR)
      .catch((e: unknown) => e);

    expect(error).toBe(original);
    expect(repositorio.eliminarPersona).not.toHaveBeenCalled();
  });

  it('CA-22: valida los cursos antes de crear nada, tras el 400 de cursos sin Docente', async () => {
    const { servicio, repositorio, orden } = crear();

    await servicio.registrar(
      datos({ roles: [Rol.ADMINISTRADOR, Rol.DOCENTE], cursosIds: [CURSO_1, CURSO_2] }),
      ACTOR,
    );

    expect(repositorio.validarCursos).toHaveBeenCalledWith([CURSO_1, CURSO_2]);
    expect(orden.indexOf('validarCursos')).toBeLessThan(orden.indexOf('crearPersona'));
  });

  it('CA-22: un curso inexistente lanza 404 sin crear persona, cuenta ni perfiles', async () => {
    const inexistente = new NotFoundException('Los siguientes cursos no existen: x');
    const { servicio, repositorio, generarCredencialesPersona } = crear({
      fallaValidarCursos: inexistente,
    });

    const error = await servicio
      .registrar(datos({ roles: [Rol.DOCENTE], cursosIds: [CURSO_1] }), ACTOR)
      .catch((e: unknown) => e);

    expect(error).toBe(inexistente);
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
    expect(generarCredencialesPersona).not.toHaveBeenCalled();
    expect(repositorio.aplicarRoles).not.toHaveBeenCalled();
  });

  it('CA-22: un curso de un área no vigente lanza 400 sin crear persona, cuenta ni perfiles', async () => {
    const noVigente = new BadRequestException('cursos de áreas no vigentes');
    const { servicio, repositorio, generarCredencialesPersona } = crear({
      fallaValidarCursos: noVigente,
    });

    const error = await servicio
      .registrar(datos({ roles: [Rol.DOCENTE], cursosIds: [CURSO_1] }), ACTOR)
      .catch((e: unknown) => e);

    expect(error).toBe(noVigente);
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
    expect(generarCredencialesPersona).not.toHaveBeenCalled();
    expect(repositorio.aplicarRoles).not.toHaveBeenCalled();
  });

  it.each([
    ['sin el rol Docente y sin cursos', { roles: [Rol.ADMINISTRADOR] }],
    ['con Docente y cursosIds vacío', { roles: [Rol.DOCENTE], cursosIds: [] }],
    ['con Docente y sin cursosIds', { roles: [Rol.DOCENTE] }],
  ])('CA-22: %s no valida cursos', async (_caso, parcial) => {
    const { servicio, repositorio } = crear();

    await servicio.registrar(datos(parcial), ACTOR);

    expect(repositorio.validarCursos).not.toHaveBeenCalled();
  });
});

describe('RegistrarPersonaService.registrar · estudiantes a cargo', () => {
  const nuevoEstudiante: VinculoConEstudiante = {
    nuevo: {
      nombres: 'Ana',
      apellidoPaterno: 'Pérez',
      dni: '71234568',
      fechaNacimiento: new Date('2012-03-01'),
      genero: 'Femenino',
    },
    parentesco: 'MADRE',
    esPrincipal: true,
  };
  const existenteEstudiante: VinculoConEstudiante = {
    estudianteId: 'est-1',
    parentesco: 'MADRE',
    esPrincipal: false,
  };

  it('CA-28: con Apoderado vincula a los estudiantes después de crear los perfiles', async () => {
    const { servicio, vinculos, orden } = crear();

    const resultado = await servicio.registrar(
      datos({
        roles: [Rol.APODERADO],
        estudiantesACargo: [nuevoEstudiante, existenteEstudiante],
      }),
      ACTOR,
    );

    expect(vinculos.vincularEstudiantes).toHaveBeenCalledWith('persona-1', [
      nuevoEstudiante,
      existenteEstudiante,
    ]);
    expect(orden.indexOf('vincular')).toBeGreaterThan(orden.indexOf('aplicarRoles'));
    expect(resultado.vinculos).toEqual({ estudiantesCreados: 1, estudiantesVinculados: 1 });
  });

  it('CA-29: sin el rol Apoderado responde 400 sin crear nada', async () => {
    const { servicio, repositorio } = crear();

    await expect(
      servicio.registrar(
        datos({ roles: [Rol.DOCENTE], estudiantesACargo: [existenteEstudiante] }),
        ACTOR,
      ),
    ).rejects.toThrow(
      'Solo se pueden indicar estudiantes a cargo si uno de los roles es Apoderado',
    );
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
  });

  it('CA-29: un estudiante repetido o con el mismo DNI que el apoderado responde 400 sin crear nada', async () => {
    const { servicio, repositorio } = crear();

    await expect(
      servicio.registrar(
        datos({
          roles: [Rol.APODERADO],
          estudiantesACargo: [existenteEstudiante, existenteEstudiante],
        }),
        ACTOR,
      ),
    ).rejects.toThrow('Un estudiante no puede repetirse');
    await expect(
      servicio.registrar(
        datos({
          roles: [Rol.APODERADO],
          estudiantesACargo: [
            { ...nuevoEstudiante, nuevo: { ...nuevoEstudiante.nuevo!, dni: '12345678' } },
          ],
        }),
        ACTOR,
      ),
    ).rejects.toThrow('Dos personas nuevas no pueden tener el mismo DNI');
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
  });

  it('CA-28: un estudiante existente que no existe o está dado de baja responde 422 sin crear nada', async () => {
    const { servicio, repositorio, vinculos } = crear({ estudiantesExisten: false });

    await expect(
      servicio.registrar(
        datos({ roles: [Rol.APODERADO], estudiantesACargo: [existenteEstudiante] }),
        ACTOR,
      ),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(vinculos.estudiantesVigentesExisten).toHaveBeenCalledWith(['est-1']);
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
  });

  it('CA-29: el DNI de un estudiante nuevo en uso responde 409 sin crear nada', async () => {
    const { servicio, repositorio, vinculos } = crear({ dnisEnUso: ['71234568'] });

    await expect(
      servicio.registrar(
        datos({ roles: [Rol.APODERADO], estudiantesACargo: [nuevoEstudiante] }),
        ACTOR,
      ),
    ).rejects.toThrow(ConflictException);
    expect(vinculos.dnisEnUso).toHaveBeenCalledWith(['71234568']);
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
  });

  it('CA-29: el correo de contacto de un estudiante nuevo debe ser único: en uso responde 409 sin crear nada', async () => {
    const { servicio, repositorio, vinculos } = crear({ correosEnUso: ['familia@correo.com'] });
    const conCorreo: VinculoConEstudiante = {
      ...nuevoEstudiante,
      nuevo: { ...nuevoEstudiante.nuevo!, correo: ' Familia@Correo.com ' },
    };

    await expect(
      servicio.registrar(datos({ roles: [Rol.APODERADO], estudiantesACargo: [conCorreo] }), ACTOR),
    ).rejects.toThrow(ConflictException);
    expect(vinculos.correosEnUso).toHaveBeenCalledWith(['familia@correo.com']);
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
  });

  it('CA-29: el apoderado y su estudiante nuevo no pueden compartir correo en la misma alta', async () => {
    const { servicio, repositorio } = crear();
    const conCorreo: VinculoConEstudiante = {
      ...nuevoEstudiante,
      nuevo: { ...nuevoEstudiante.nuevo!, correo: 'ana@colegio.edu.pe' },
    };

    await expect(
      servicio.registrar(datos({ roles: [Rol.APODERADO], estudiantesACargo: [conCorreo] }), ACTOR),
    ).rejects.toThrow('Dos personas nuevas no pueden tener el mismo correo');
    expect(repositorio.crearPersona).not.toHaveBeenCalled();
  });

  it('CA-28: sin estudiantes a cargo no toca el puerto de vínculos', async () => {
    const { servicio, vinculos } = crear();

    const resultado = await servicio.registrar(datos({ roles: [Rol.APODERADO] }), ACTOR);

    expect(vinculos.vincularEstudiantes).not.toHaveBeenCalled();
    expect(resultado.vinculos).toBeUndefined();
  });
});
