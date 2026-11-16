/**
 * @description Pruebas del caso de uso de gestión de roles: consulta del estado de una persona y cambio
 * de sus roles, con un doble en memoria del repositorio.
 */
import {
  ArgumentsHost,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from '../../../../../common/filtros/http-exception.filter.js';
import type { LoggerService } from '../../../../../common/logger/logger.service.js';
import { Rol, type RolTipo } from '../../../../../common/constants/roles.constants.js';
import {
  RepositorioRoles,
  type CambioDeRoles,
  type EstadoPersonaRoles,
} from '../../dominio/puertos/repositorio-roles.js';
import {
  CODIGO_CAMBIO_ROLES_RECHAZADO,
  CodigoAdvertencia,
  MENSAJE_CAMBIO_ROLES_RECHAZADO,
  MotivoRechazo,
  type ContextoRoles,
} from '../../dominio/tipos/roles.types.js';
import { GestionRolesService } from '../gestion-roles.service.js';

const ACTOR = 'cuenta-actor';

function contexto(parcial: Partial<ContextoRoles> = {}): ContextoRoles {
  return {
    actorEsLaPersona: false,
    rolesActuales: [Rol.DOCENTE],
    tienePerfilDocente: true,
    tienePerfilApoderado: false,
    tienePerfilEstudiante: false,
    esTutorVigente: false,
    estudiantesSoloConEsteApoderado: 0,
    clasesAsignadasVigentes: 0,
    administradoresActivosOtros: 2,
    directoresActivosOtros: 1,
    ...parcial,
  };
}

function estado(parcial: Partial<EstadoPersonaRoles> = {}): EstadoPersonaRoles {
  return {
    personaId: 'p1',
    nombre: 'Ana Pérez',
    cuentaId: 'c1',
    correoAcceso: 'ana@colegio.edu.pe',
    estadoCuenta: 'ACTIVA',
    contexto: contexto(),
    cursosAnteriores: [],
    ...parcial,
  };
}

/** Cambio que el servicio espera enviar al puerto; cada prueba completa solo lo que le importa. */
function cambio(parcial: Partial<CambioDeRoles> = {}): CambioDeRoles {
  return {
    agregar: [],
    quitar: [],
    perfilesAActivar: [],
    perfilesADarDeBaja: [],
    cursosIds: [],
    ...parcial,
  };
}

/** Doble en memoria del puerto: devuelve el estado dado y registra lecturas y escrituras. */
function crearServicio(devuelto: EstadoPersonaRoles | null): {
  servicio: GestionRolesService;
  contextoDePersona: ReturnType<typeof vi.fn>;
  aplicarRoles: ReturnType<typeof vi.fn>;
} {
  const contextoDePersona = vi.fn().mockResolvedValue(devuelto);
  const aplicarRoles = vi.fn().mockResolvedValue(undefined);
  const repositorio = { contextoDePersona, aplicarRoles } as unknown as RepositorioRoles;
  return { servicio: new GestionRolesService(repositorio), contextoDePersona, aplicarRoles };
}

async function rechazoDe(promesa: Promise<unknown>): Promise<UnprocessableEntityException> {
  const error = await promesa.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(UnprocessableEntityException);
  return error as UnprocessableEntityException;
}

/** Cuerpo que recibe el cliente: la excepción pasa por el filtro global, como en la aplicación real. */
function cuerpoQueRecibeElCliente(error: UnprocessableEntityException): Record<string, unknown> {
  const json = vi.fn();
  const anfitrion = {
    switchToHttp: () => ({
      getResponse: () => ({ status: vi.fn().mockReturnValue({ json }) }),
      getRequest: () => ({ url: '/api/usuarios/personas/p1/roles', method: 'PUT' }),
    }),
  } as unknown as ArgumentsHost;
  new HttpExceptionFilter({ error: vi.fn() } as unknown as LoggerService).catch(error, anfitrion);
  return json.mock.calls[0][0] as Record<string, unknown>;
}

describe('GestionRolesService.obtenerEstado', () => {
  it('persona inexistente: lanza NotFoundException', async () => {
    const { servicio } = crearServicio(null);
    await expect(servicio.obtenerEstado('p1', ACTOR)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('CA-09: persona sin cuenta devuelve tieneCuenta false y las cuatro opciones no editables', async () => {
    const { servicio } = crearServicio(
      estado({ cuentaId: null, correoAcceso: null, estadoCuenta: null }),
    );

    const vista = await servicio.obtenerEstado('p1', ACTOR);

    expect(vista.tieneCuenta).toBe(false);
    expect(vista.roles).toEqual([]);
    expect(vista.opciones).toHaveLength(4);
    expect(
      vista.opciones.every(
        (o) =>
          !o.editable && !o.marcado && o.motivo === null && !o.tienePerfil && o.cantidad === null,
      ),
    ).toBe(true);
    expect(vista.cursosAnteriores).toEqual([]);
  });

  it('CA-19b: con cuenta, trae los cursos del perfil de docente dado de baja para pre-marcarlos', async () => {
    const { servicio } = crearServicio(
      estado({
        cursosAnteriores: ['curso-1', 'curso-2'],
        contexto: contexto({ rolesActuales: [Rol.ADMINISTRADOR], tienePerfilDocente: false }),
      }),
    );

    const vista = await servicio.obtenerEstado('p1', ACTOR);

    expect(vista.cursosAnteriores).toEqual(['curso-1', 'curso-2']);
    expect(vista.opciones.find((o) => o.rol === Rol.DOCENTE)).toMatchObject({
      marcado: false,
      tienePerfil: false,
      editable: true,
    });
  });

  it('CA-20: la opción trae si el perfil está vigente y la cantidad que bloquea', async () => {
    const { servicio } = crearServicio(
      estado({ contexto: contexto({ clasesAsignadasVigentes: 4 }) }),
    );

    const vista = await servicio.obtenerEstado('p1', ACTOR);

    expect(vista.opciones.find((o) => o.rol === Rol.DOCENTE)).toMatchObject({
      tienePerfil: true,
      editable: false,
      motivo: MotivoRechazo.DOCENTE_CON_CLASES_ASIGNADAS,
      cantidad: 4,
    });
  });

  it('persona con cuenta: devuelve datos, roles, opciones y directoresActivosOtros con una sola lectura', async () => {
    const { servicio, contextoDePersona } = crearServicio(estado());

    const vista = await servicio.obtenerEstado('p1', ACTOR);

    expect(contextoDePersona).toHaveBeenCalledTimes(1);
    expect(contextoDePersona).toHaveBeenCalledWith('p1', ACTOR);
    expect(vista).toMatchObject({
      personaId: 'p1',
      nombre: 'Ana Pérez',
      tieneCuenta: true,
      correoAcceso: 'ana@colegio.edu.pe',
      estadoCuenta: 'ACTIVA',
      roles: [Rol.DOCENTE],
      directoresActivosOtros: 1,
    });
    expect(vista.opciones.find((o) => o.rol === Rol.DOCENTE)).toMatchObject({
      marcado: true,
      editable: true,
    });
  });
  it('CA-07: cuenta con rol Estudiante sin perfil vigente: Director y Administrador no son editables', async () => {
    const { servicio } = crearServicio(
      estado({
        contexto: contexto({ rolesActuales: [Rol.ESTUDIANTE], tienePerfilEstudiante: false }),
      }),
    );

    const vista = await servicio.obtenerEstado('p1', ACTOR);

    for (const rol of [Rol.DIRECTOR, Rol.ADMINISTRADOR]) {
      expect(vista.opciones.find((o) => o.rol === rol)).toMatchObject({
        editable: false,
        motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO,
      });
    }
  });
});

describe('GestionRolesService.fijarRoles', () => {
  it('persona inexistente: lanza NotFoundException y no escribe', async () => {
    const { servicio, aplicarRoles } = crearServicio(null);
    await expect(servicio.fijarRoles('p1', [Rol.DOCENTE], ACTOR)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(aplicarRoles).not.toHaveBeenCalled();
  });

  it('CA-09: persona sin cuenta lanza ConflictException con el mensaje de credenciales', async () => {
    const { servicio, aplicarRoles } = crearServicio(estado({ cuentaId: null }));
    const error = await servicio.fijarRoles('p1', [Rol.DOCENTE], ACTOR).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).message).toBe(
      'La persona todavía no tiene cuenta de acceso. Genere sus credenciales primero.',
    );
    expect(aplicarRoles).not.toHaveBeenCalled();
  });

  it('CA-01: agregar Administrador llama a aplicarRoles con agregar [Administrador] y quitar []', async () => {
    const { servicio, contextoDePersona, aplicarRoles } = crearServicio(estado());

    const resultado = await servicio.fijarRoles('p1', [Rol.DOCENTE, Rol.ADMINISTRADOR], ACTOR);

    expect(contextoDePersona).toHaveBeenCalledTimes(1);
    expect(aplicarRoles).toHaveBeenCalledWith('c1', 'p1', cambio({ agregar: [Rol.ADMINISTRADOR] }));
    expect(resultado).toEqual({
      roles: [Rol.DOCENTE, Rol.ADMINISTRADOR],
      advertencias: [],
      perfilesActivados: [],
      perfilesDadosDeBaja: [],
    });
  });

  it('quitar un rol gestionable lo envía en quitar', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({ contexto: contexto({ rolesActuales: [Rol.DOCENTE, Rol.ADMINISTRADOR] }) }),
    );

    const resultado = await servicio.fijarRoles('p1', [Rol.ADMINISTRADOR], ACTOR);

    expect(aplicarRoles).toHaveBeenCalledWith(
      'c1',
      'p1',
      cambio({ quitar: [Rol.DOCENTE], perfilesADarDeBaja: ['Docente'] }),
    );
    expect(resultado.roles).toEqual([Rol.ADMINISTRADOR]);
  });

  it('CA-03: quitar al último Director guarda y devuelve la advertencia SIN_DIRECTOR', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({
        contexto: contexto({
          rolesActuales: [Rol.DIRECTOR, Rol.ADMINISTRADOR],
          directoresActivosOtros: 0,
        }),
      }),
    );

    const resultado = await servicio.fijarRoles('p1', [Rol.ADMINISTRADOR], ACTOR);

    expect(aplicarRoles).toHaveBeenCalledWith('c1', 'p1', cambio({ quitar: [Rol.DIRECTOR] }));
    expect(resultado.advertencias).toEqual([CodigoAdvertencia.SIN_DIRECTOR]);
  });

  it('CA-02: un segundo Director guarda y devuelve la advertencia VARIOS_DIRECTORES', async () => {
    const { servicio, aplicarRoles } = crearServicio(estado());

    const resultado = await servicio.fijarRoles('p1', [Rol.DOCENTE, Rol.DIRECTOR], ACTOR);

    expect(aplicarRoles).toHaveBeenCalledWith('c1', 'p1', cambio({ agregar: [Rol.DIRECTOR] }));
    expect(resultado.advertencias).toEqual([CodigoAdvertencia.VARIOS_DIRECTORES]);
  });

  type CasoRechazo = [string, MotivoRechazo, RolTipo | null, RolTipo[], Partial<ContextoRoles>];
  const casosDeRechazo: CasoRechazo[] = [
    [
      'CA-04',
      MotivoRechazo.AUTOQUITAR_ADMINISTRADOR,
      Rol.ADMINISTRADOR,
      [Rol.DOCENTE],
      { rolesActuales: [Rol.ADMINISTRADOR, Rol.DOCENTE], actorEsLaPersona: true },
    ],
    [
      'CA-05',
      MotivoRechazo.ULTIMO_ADMINISTRADOR,
      Rol.ADMINISTRADOR,
      [Rol.DOCENTE],
      { rolesActuales: [Rol.ADMINISTRADOR, Rol.DOCENTE], administradoresActivosOtros: 0 },
    ],
    [
      'CA-06',
      MotivoRechazo.DOCENTE_ES_TUTOR,
      Rol.DOCENTE,
      [Rol.APODERADO],
      { rolesActuales: [Rol.DOCENTE, Rol.TUTOR], tienePerfilApoderado: true, esTutorVigente: true },
    ],
    ['CA-07', MotivoRechazo.ESTUDIANTE_EXCLUSIVO, Rol.ESTUDIANTE, [Rol.ESTUDIANTE], {}],
    [
      'CA-07',
      MotivoRechazo.ESTUDIANTE_EXCLUSIVO,
      Rol.ADMINISTRADOR,
      [Rol.ADMINISTRADOR],
      { rolesActuales: [Rol.ESTUDIANTE], tienePerfilEstudiante: false },
    ],
    ['CA-10', MotivoRechazo.SIN_ROLES, null, [], {}],
  ];

  it.each(casosDeRechazo)(
    '%s: rechaza con 422 y motivo %s sin llamar a aplicarRoles',
    async (_ca, motivo, rol, solicitados, parcial) => {
      const { servicio, aplicarRoles } = crearServicio(estado({ contexto: contexto(parcial) }));

      const error = await rechazoDe(servicio.fijarRoles('p1', solicitados, ACTOR));

      const cuerpo = cuerpoQueRecibeElCliente(error);
      expect(cuerpo).toMatchObject({
        statusCode: 422,
        message: MENSAJE_CAMBIO_ROLES_RECHAZADO,
        codigo: CODIGO_CAMBIO_ROLES_RECHAZADO,
      });
      expect(cuerpo.detalle).toContainEqual({ rol, motivo });
      expect(aplicarRoles).not.toHaveBeenCalled();
    },
  );

  it('CA-06 y CA-07: el cuerpo del 422 que recibe el cliente trae todos los rechazos', async () => {
    const { servicio } = crearServicio(estado());

    const error = await rechazoDe(servicio.fijarRoles('p1', [Rol.TUTOR, Rol.ESTUDIANTE], ACTOR));

    expect(cuerpoQueRecibeElCliente(error).detalle).toEqual(
      expect.arrayContaining([
        { rol: Rol.TUTOR, motivo: MotivoRechazo.TUTOR_GESTIONADO_POR_TUTORIA },
        { rol: Rol.ESTUDIANTE, motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO },
      ]),
    );
  });

  it('Tutor que la cuenta ya tiene se ignora en el pedido: nunca va en agregar ni en quitar', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({
        contexto: contexto({ rolesActuales: [Rol.DOCENTE, Rol.TUTOR], tienePerfilApoderado: true }),
      }),
    );

    const resultado = await servicio.fijarRoles(
      'p1',
      [Rol.DOCENTE, Rol.TUTOR, Rol.APODERADO],
      ACTOR,
    );

    expect(aplicarRoles).toHaveBeenCalledWith('c1', 'p1', cambio({ agregar: [Rol.APODERADO] }));
    expect(resultado.roles).toEqual([Rol.DOCENTE, Rol.APODERADO, Rol.TUTOR]);
  });

  it('Tutor existente que no viene en el pedido tampoco se quita', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({
        contexto: contexto({ rolesActuales: [Rol.DOCENTE, Rol.TUTOR], tienePerfilApoderado: true }),
      }),
    );

    await servicio.fijarRoles('p1', [Rol.DOCENTE, Rol.APODERADO], ACTOR);

    const [, , { agregar, quitar }] = aplicarRoles.mock.calls[0] as [string, string, CambioDeRoles];
    expect([...agregar, ...quitar]).not.toContain(Rol.TUTOR);
  });

  it('CA-07: Estudiante que la cuenta ya tiene nunca va en agregar ni en quitar', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({
        contexto: contexto({ rolesActuales: [Rol.ESTUDIANTE], tienePerfilEstudiante: true }),
      }),
    );

    const resultado = await servicio.fijarRoles('p1', [], ACTOR);

    const [, , { agregar, quitar }] = aplicarRoles.mock.calls[0] as [string, string, CambioDeRoles];
    expect([...agregar, ...quitar]).not.toContain(Rol.ESTUDIANTE);
    expect(resultado.roles).toEqual([Rol.ESTUDIANTE]);
  });

  it('CA-17: dar Docente a quien no tiene el perfil lo pide activar y pasa los cursos elegidos', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({
        contexto: contexto({ rolesActuales: [Rol.ADMINISTRADOR], tienePerfilDocente: false }),
      }),
    );

    const resultado = await servicio.fijarRoles('p1', [Rol.ADMINISTRADOR, Rol.DOCENTE], ACTOR, [
      'curso-1',
      'curso-2',
    ]);

    expect(aplicarRoles).toHaveBeenCalledWith(
      'c1',
      'p1',
      cambio({
        agregar: [Rol.DOCENTE],
        perfilesAActivar: ['Docente'],
        cursosIds: ['curso-1', 'curso-2'],
      }),
    );
    expect(resultado.perfilesActivados).toEqual(['Docente']);
    expect(resultado.perfilesDadosDeBaja).toEqual([]);
  });

  it('CA-18: dar Apoderado a quien no tiene el perfil lo pide activar sin cursos', async () => {
    const { servicio, aplicarRoles } = crearServicio(estado());

    const resultado = await servicio.fijarRoles('p1', [Rol.DOCENTE, Rol.APODERADO], ACTOR, [
      'curso-9',
    ]);

    expect(aplicarRoles).toHaveBeenCalledWith(
      'c1',
      'p1',
      cambio({ agregar: [Rol.APODERADO], perfilesAActivar: ['Apoderado'] }),
    );
    expect(resultado.perfilesActivados).toEqual(['Apoderado']);
  });

  it('CA-19: quitar Docente con el perfil vigente lo pide dar de baja y lo informa', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({ contexto: contexto({ rolesActuales: [Rol.DOCENTE, Rol.ADMINISTRADOR] }) }),
    );

    const resultado = await servicio.fijarRoles('p1', [Rol.ADMINISTRADOR], ACTOR);

    expect(aplicarRoles).toHaveBeenCalledWith(
      'c1',
      'p1',
      cambio({ quitar: [Rol.DOCENTE], perfilesADarDeBaja: ['Docente'] }),
    );
    expect(resultado.perfilesDadosDeBaja).toEqual(['Docente']);
    expect(resultado.perfilesActivados).toEqual([]);
  });

  it('CA-17: el perfil se crea solo al dar el rol; uno suelto que ya tiene no lo crea al guardar otro cambio', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({
        contexto: contexto({
          rolesActuales: [Rol.DOCENTE],
          tienePerfilDocente: false,
          directoresActivosOtros: 0,
        }),
      }),
    );

    const resultado = await servicio.fijarRoles('p1', [Rol.DOCENTE, Rol.DIRECTOR], ACTOR, [
      'curso-1',
    ]);

    expect(aplicarRoles).toHaveBeenCalledWith('c1', 'p1', cambio({ agregar: [Rol.DIRECTOR] }));
    expect(resultado.perfilesActivados).toEqual([]);
  });

  it('CA-20: el 422 conserva la cantidad que bloquea y no aplica nada aunque el dominio informe perfiles', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({
        contexto: contexto({
          rolesActuales: [Rol.DOCENTE, Rol.APODERADO],
          tienePerfilApoderado: true,
          clasesAsignadasVigentes: 5,
          estudiantesSoloConEsteApoderado: 2,
        }),
      }),
    );

    const error = await rechazoDe(servicio.fijarRoles('p1', [Rol.ADMINISTRADOR], ACTOR));

    expect(cuerpoQueRecibeElCliente(error).detalle).toEqual([
      { rol: Rol.DOCENTE, motivo: MotivoRechazo.DOCENTE_CON_CLASES_ASIGNADAS, cantidad: 5 },
      { rol: Rol.APODERADO, motivo: MotivoRechazo.APODERADO_UNICO_DE_ESTUDIANTES, cantidad: 2 },
    ]);
    expect(aplicarRoles).not.toHaveBeenCalled();
  });

  it('CA-24: un ex tutor de un año cerrado puede dejar de ser Docente', async () => {
    const { servicio, aplicarRoles } = crearServicio(
      estado({
        contexto: contexto({
          rolesActuales: [Rol.DOCENTE, Rol.TUTOR, Rol.ADMINISTRADOR],
          esTutorVigente: false,
        }),
      }),
    );

    await servicio.fijarRoles('p1', [Rol.ADMINISTRADOR], ACTOR);

    expect(aplicarRoles).toHaveBeenCalledWith(
      'c1',
      'p1',
      cambio({ quitar: [Rol.DOCENTE], perfilesADarDeBaja: ['Docente'] }),
    );
  });
});
