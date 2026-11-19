/**
 * @description Pruebas del adaptador Prisma de roles: arma el contexto de las reglas con lecturas
 * agrupadas y aplica el cambio (roles y perfiles) en una transacción que se revierte si una regla falla.
 */
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { estado_anio_escolar, estado_cuenta, Prisma } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import type { CambioDeRoles } from '../../dominio/puertos/repositorio-roles.js';
import {
  CODIGO_CAMBIO_ROLES_RECHAZADO,
  MENSAJE_CAMBIO_ROLES_RECHAZADO,
  MotivoRechazo,
} from '../../dominio/tipos/roles.types.js';
import { RepositorioRolesPrisma } from '../repositorio-roles.prisma.js';

const ESTADOS_ACTIVOS = { in: [estado_cuenta.ACTIVA, estado_cuenta.PENDIENTE] };
const ANIO_NO_CERRADO = { activo: { not: estado_anio_escolar.CERRADO } };

function personaConCuenta(sobrescribir: Record<string, unknown> = {}) {
  return {
    id: 'persona-1',
    nombres: 'Ana María',
    apellido_paterno: 'Quispe',
    apellido_materno: 'Rojas',
    cuenta_usuario: {
      id: 'cuenta-1',
      correo_acceso: 'ana@colegio.edu.pe',
      estado: estado_cuenta.ACTIVA,
      cuenta_rol: [{ rol: { nombre: Rol.DOCENTE } }, { rol: { nombre: Rol.TUTOR } }],
    },
    docente: { id: 'doc-1', fecha_eliminacion: null, docente_componente: [] },
    apoderado: [],
    estudiante: [],
    ...sobrescribir,
  };
}

interface ConsultaConteo {
  where: { cuenta_rol: { some: { rol: { nombre: string } } } };
}

interface ConteosDeBloqueo {
  tutorias?: number;
  clases?: number;
  estudiantes?: number;
}

function crearLectura(
  persona: unknown,
  administradores = 2,
  directores = 1,
  { tutorias = 0, clases = 0, estudiantes = 0 }: ConteosDeBloqueo = {},
) {
  const count = vi
    .fn()
    .mockImplementation(({ where }: ConsultaConteo) =>
      Promise.resolve(
        where.cuenta_rol.some.rol.nombre === Rol.ADMINISTRADOR ? administradores : directores,
      ),
    );
  const findFirst = vi.fn().mockResolvedValue(persona);
  const prisma = {
    persona: { findFirst },
    cuenta_usuario: { count },
    seccion_grado_anio: { count: vi.fn().mockResolvedValue(tutorias) },
    asignacion_curso: { count: vi.fn().mockResolvedValue(clases) },
    estudiante: { count: vi.fn().mockResolvedValue(estudiantes) },
  };
  return { repositorio: new RepositorioRolesPrisma(prisma as never), findFirst, count, prisma };
}

describe('RepositorioRolesPrisma.contextoDePersona', () => {
  it('CA-05 y CA-08: arma roles actuales, perfiles y conteos de otras cuentas activas', async () => {
    const { repositorio } = crearLectura(personaConCuenta(), 3, 2);

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(estado).toEqual({
      personaId: 'persona-1',
      nombre: 'Ana María Quispe Rojas',
      cuentaId: 'cuenta-1',
      correoAcceso: 'ana@colegio.edu.pe',
      estadoCuenta: estado_cuenta.ACTIVA,
      cursosAnteriores: [],
      contexto: {
        actorEsLaPersona: false,
        rolesActuales: [Rol.DOCENTE, Rol.TUTOR],
        tienePerfilDocente: true,
        tienePerfilApoderado: false,
        tienePerfilEstudiante: false,
        esTutorVigente: false,
        estudiantesSoloConEsteApoderado: 0,
        clasesAsignadasVigentes: 0,
        administradoresActivosOtros: 3,
        directoresActivosOtros: 2,
      },
    });
  });

  it('CA-04: detecta que quien actúa es la propia persona', async () => {
    const { repositorio } = crearLectura(personaConCuenta());

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-1');

    expect(estado?.contexto.actorEsLaPersona).toBe(true);
  });

  it('CA-07 y CA-08: los perfiles de apoderado y estudiante cuentan solo si no están eliminados', async () => {
    const { repositorio, findFirst } = crearLectura(
      personaConCuenta({
        docente: null,
        apoderado: [{ id: 'ap-1' }],
        estudiante: [{ id: 'es-1' }],
      }),
    );

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(estado?.contexto).toMatchObject({
      tienePerfilDocente: false,
      tienePerfilApoderado: true,
      tienePerfilEstudiante: true,
    });
    const { select, where } = findFirst.mock.calls[0][0];
    expect(where).toEqual({ id: 'persona-1', fecha_eliminacion: null });
    expect(select.apoderado.where).toEqual({ fecha_eliminacion: null });
    expect(select.estudiante.where).toEqual({ fecha_eliminacion: null });
  });

  it('CA-19: un perfil de docente dado de baja no es vigente y deja sus cursos anteriores para reactivarlo', async () => {
    const { repositorio, prisma } = crearLectura(
      personaConCuenta({
        docente: {
          id: 'doc-1',
          fecha_eliminacion: new Date('2026-10-01'),
          docente_componente: [
            { componente_curricular_id: 'curso-1' },
            { componente_curricular_id: 'curso-2' },
          ],
        },
      }),
    );

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(estado?.contexto.tienePerfilDocente).toBe(false);
    expect(estado?.cursosAnteriores).toEqual(['curso-1', 'curso-2']);
    expect(prisma.seccion_grado_anio.count).not.toHaveBeenCalled();
    expect(prisma.asignacion_curso.count).not.toHaveBeenCalled();
  });

  it('CA-24: es tutor vigente solo por una sección de un año no cerrado, con una consulta', async () => {
    const { repositorio, prisma } = crearLectura(personaConCuenta(), 2, 1, { tutorias: 1 });

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(estado?.contexto.esTutorVigente).toBe(true);
    expect(prisma.seccion_grado_anio.count).toHaveBeenCalledTimes(1);
    expect(prisma.seccion_grado_anio.count).toHaveBeenCalledWith({
      where: { tutor_docente_id: 'doc-1', anio_escolar: ANIO_NO_CERRADO },
    });
  });

  it('CA-24: sin tutorías en años no cerrados no es tutor vigente', async () => {
    const { repositorio } = crearLectura(personaConCuenta(), 2, 1, { tutorias: 0 });

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(estado?.contexto.esTutorVigente).toBe(false);
  });

  it('CA-20: cuenta las clases del docente en horarios de años no cerrados con una consulta', async () => {
    const { repositorio, prisma } = crearLectura(personaConCuenta(), 2, 1, { clases: 6 });

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(estado?.contexto.clasesAsignadasVigentes).toBe(6);
    expect(prisma.asignacion_curso.count).toHaveBeenCalledTimes(1);
    expect(prisma.asignacion_curso.count).toHaveBeenCalledWith({
      where: {
        docente_id: 'doc-1',
        horario: { seccion_grado_anio: { anio_escolar: ANIO_NO_CERRADO } },
      },
    });
  });

  it('CA-20: cuenta los estudiantes cuyo único apoderado vigente es esta persona con una consulta', async () => {
    const { repositorio, prisma } = crearLectura(
      personaConCuenta({ docente: null, apoderado: [{ id: 'ap-1' }] }),
      2,
      1,
      { estudiantes: 2 },
    );

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(estado?.contexto.estudiantesSoloConEsteApoderado).toBe(2);
    expect(prisma.estudiante.count).toHaveBeenCalledTimes(1);
    expect(prisma.estudiante.count).toHaveBeenCalledWith({
      where: {
        fecha_eliminacion: null,
        estudiante_apoderado: {
          some: { apoderado: { persona_id: 'persona-1', fecha_eliminacion: null } },
          none: { apoderado: { persona_id: { not: 'persona-1' }, fecha_eliminacion: null } },
        },
      },
    });
  });

  it('CA-20: sin perfil vigente de docente ni de apoderado no consulta tutorías, clases ni estudiantes', async () => {
    const { repositorio, prisma } = crearLectura(personaConCuenta({ docente: null }));

    await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(prisma.seccion_grado_anio.count).not.toHaveBeenCalled();
    expect(prisma.asignacion_curso.count).not.toHaveBeenCalled();
    expect(prisma.estudiante.count).not.toHaveBeenCalled();
  });

  it('CA-05: cuenta administradores y directores activos excluyendo la cuenta de la persona', async () => {
    const { repositorio, count } = crearLectura(personaConCuenta());

    await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(count).toHaveBeenCalledTimes(2);
    for (const rol of [Rol.ADMINISTRADOR, Rol.DIRECTOR]) {
      expect(count).toHaveBeenCalledWith({
        where: {
          id: { not: 'cuenta-1' },
          estado: ESTADOS_ACTIVOS,
          persona: { fecha_eliminacion: null },
          cuenta_rol: { some: { rol: { nombre: rol } } },
        },
      });
    }
  });

  it('CA-09: sin cuenta, devuelve la persona sin roles y cuenta a todos los activos', async () => {
    const { repositorio, count } = crearLectura(personaConCuenta({ cuenta_usuario: null }), 1, 1);

    const estado = await repositorio.contextoDePersona('persona-1', 'cuenta-9');

    expect(estado).toMatchObject({ cuentaId: null, correoAcceso: null, estadoCuenta: null });
    expect(estado?.contexto).toMatchObject({
      actorEsLaPersona: false,
      rolesActuales: [],
      administradoresActivosOtros: 1,
    });
    expect(count.mock.calls[0][0].where).not.toHaveProperty('id');
  });

  it('devuelve null si la persona no existe o está eliminada', async () => {
    const { repositorio, count } = crearLectura(null);

    expect(await repositorio.contextoDePersona('persona-1', 'cuenta-9')).toBeNull();
    expect(count).not.toHaveBeenCalled();
  });
});

const AHORA = new Date('2026-11-17T03:00:00.000Z'); // 22:00 del 16 de noviembre en Lima
const HOY_LIMA = new Date('2026-11-16T00:00:00.000Z');

interface OpcionesEscritura {
  administradoresTrasEscribir?: number;
  rolesEnBd?: string[];
  docente?: { id: string; fecha_eliminacion: Date | null } | null;
  apoderado?: { id: string; fecha_eliminacion: Date | null } | null;
  codigosExistentes?: string[];
  componentes?: unknown[];
  bloqueos?: ConteosDeBloqueo;
}

/** Cambio de roles vacío; cada prueba completa solo lo que necesita. */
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

/**
 * Doble de la transacción: anota el orden de las sentencias y, como Prisma, descarta lo escrito si la
 * función falla (`confirmadas` queda vacío); si termina bien, `confirmadas` trae lo escrito.
 */
function crearEscritura(opciones: OpcionesEscritura = {}) {
  const {
    administradoresTrasEscribir = 1,
    rolesEnBd = Object.values(Rol),
    docente = null,
    apoderado = null,
    codigosExistentes = [],
    componentes,
    bloqueos = {},
  } = opciones;
  const orden: string[] = [];
  const escrituras: string[] = [];
  const anotar = <T>(paso: string, valor: T, escribe = false) =>
    vi.fn().mockImplementation(() => {
      orden.push(paso);
      if (escribe) {
        escrituras.push(paso);
      }
      return Promise.resolve(valor);
    });
  const tx = {
    $executeRaw: anotar('bloqueo', 1),
    rol: {
      findMany: anotar(
        'roles',
        rolesEnBd.map((nombre) => ({ id: `id-${nombre}`, nombre })),
      ),
    },
    cuenta_rol: {
      createMany: anotar('crear', { count: 1 }, true),
      deleteMany: anotar('borrar', { count: 1 }, true),
    },
    cuenta_usuario: { count: anotar('contar', administradoresTrasEscribir) },
    docente: {
      findUnique: anotar('docente-buscar', docente),
      findMany: anotar(
        'docente-codigos',
        codigosExistentes.map((codigo_docente) => ({ codigo_docente })),
      ),
      create: anotar('docente-crear', { id: 'doc-nuevo' }, true),
      update: anotar('docente-reactivar', {}, true),
      updateMany: anotar('docente-baja', { count: 1 }, true),
    },
    docente_componente: {
      deleteMany: anotar('cursos-quitar', { count: 0 }, true),
      createMany: anotar('cursos-crear', { count: 0 }, true),
    },
    componente_curricular: {
      findMany: vi.fn().mockImplementation(({ where }: { where: { id: { in: string[] } } }) => {
        orden.push('cursos-validar');
        return Promise.resolve(
          componentes ?? where.id.in.map((id) => ({ id, area_curricular: { vigencia: true } })),
        );
      }),
    },
    apoderado: {
      findFirst: anotar('apoderado-buscar', apoderado),
      create: anotar('apoderado-crear', { id: 'ap-nuevo' }, true),
      update: anotar('apoderado-reactivar', {}, true),
      updateMany: anotar('apoderado-baja', { count: 1 }, true),
    },
    seccion_grado_anio: { count: anotar('tutorias', bloqueos.tutorias ?? 0) },
    asignacion_curso: { count: anotar('clases', bloqueos.clases ?? 0) },
    estudiante: { count: anotar('estudiantes', bloqueos.estudiantes ?? 0) },
  };
  let confirmadas: string[] = [];
  const transaction = vi.fn(async (fn: (cliente: typeof tx) => Promise<unknown>) => {
    confirmadas = [];
    const resultado = await fn(tx);
    confirmadas = [...escrituras];
    return resultado;
  });
  const repositorio = new RepositorioRolesPrisma({ $transaction: transaction } as never);
  return { repositorio, tx, transaction, orden, confirmadas: () => confirmadas };
}

const DOCENTE_DE_BAJA = { id: 'doc-1', fecha_eliminacion: new Date('2026-10-01') };
const APODERADO_DE_BAJA = { id: 'ap-1', fecha_eliminacion: new Date('2026-10-01') };

describe('RepositorioRolesPrisma.aplicarRoles (roles)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AHORA);
  });
  afterEach(() => vi.useRealTimers());

  it('CA-01: crea los vínculos que faltan y borra los retirados dentro de una transacción', async () => {
    const { repositorio, tx, transaction } = crearEscritura();

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ agregar: [Rol.DIRECTOR], quitar: [Rol.DOCENTE] }),
    );

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.rol.findMany).toHaveBeenCalledWith({
      where: { nombre: { in: [Rol.DIRECTOR, Rol.DOCENTE] } },
      select: { id: true, nombre: true },
    });
    expect(tx.cuenta_rol.createMany).toHaveBeenCalledWith({
      data: [{ cuenta_usuario_id: 'cuenta-1', rol_id: `id-${Rol.DIRECTOR}` }],
      skipDuplicates: true,
    });
    expect(tx.cuenta_rol.deleteMany).toHaveBeenCalledWith({
      where: { cuenta_usuario_id: 'cuenta-1', rol_id: { in: [`id-${Rol.DOCENTE}`] } },
    });
  });

  it('CA-01: sin roles que quitar no ejecuta el borrado', async () => {
    const { repositorio, tx } = crearEscritura();

    await repositorio.aplicarRoles('cuenta-1', 'persona-1', cambio({ agregar: [Rol.DIRECTOR] }));

    expect(tx.cuenta_rol.deleteMany).not.toHaveBeenCalled();
    expect(tx.cuenta_rol.createMany).toHaveBeenCalledTimes(1);
  });

  it('CA-05: fija READ COMMITTED de forma explícita para que el recuento posterior vea lo confirmado por quien tenía el bloqueo', async () => {
    const { repositorio, transaction } = crearEscritura();

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ quitar: [Rol.ADMINISTRADOR] }),
    );

    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  });

  it('CA-05: toma el bloqueo antes de escribir y no vuelve a contar si no se retira Administrador ni se da de baja un perfil', async () => {
    const { repositorio, tx, orden } = crearEscritura();

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ agregar: [Rol.DIRECTOR], quitar: [Rol.TUTOR] }),
    );

    expect(orden).toEqual(['bloqueo', 'roles', 'crear', 'borrar']);
    expect(tx.cuenta_usuario.count).not.toHaveBeenCalled();
    expect(tx.seccion_grado_anio.count).not.toHaveBeenCalled();
  });

  it('CA-05: al retirar Administrador vuelve a contar los administradores activos tras escribir', async () => {
    const { repositorio, tx, orden } = crearEscritura();

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ quitar: [Rol.ADMINISTRADOR] }),
    );

    expect(orden).toEqual(['bloqueo', 'roles', 'borrar', 'contar']);
    expect(tx.cuenta_usuario.count).toHaveBeenCalledWith({
      where: {
        estado: ESTADOS_ACTIVOS,
        persona: { fecha_eliminacion: null },
        cuenta_rol: { some: { rol: { nombre: Rol.ADMINISTRADOR } } },
      },
    });
  });

  it('CA-05: si no queda ningún administrador activo lanza 422 ULTIMO_ADMINISTRADOR y la transacción se revierte', async () => {
    const { repositorio, confirmadas } = crearEscritura({ administradoresTrasEscribir: 0 });

    const intento = repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ quitar: [Rol.ADMINISTRADOR] }),
    );

    await expect(intento).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(intento).rejects.toMatchObject({
      response: {
        message: MENSAJE_CAMBIO_ROLES_RECHAZADO,
        codigo: CODIGO_CAMBIO_ROLES_RECHAZADO,
        detalle: [{ rol: Rol.ADMINISTRADOR, motivo: MotivoRechazo.ULTIMO_ADMINISTRADOR }],
      },
    });
    expect(confirmadas()).toEqual([]);
  });

  it('lanza InternalServerErrorException con el nombre si el rol no está en la tabla rol', async () => {
    const { repositorio, tx } = crearEscritura({ rolesEnBd: [Rol.DOCENTE] });

    const intento = repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ agregar: [Rol.DIRECTOR] }),
    );

    await expect(intento).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(intento).rejects.toThrow(Rol.DIRECTOR);
    expect(tx.cuenta_rol.createMany).not.toHaveBeenCalled();
  });
});

describe('RepositorioRolesPrisma.aplicarRoles (perfiles)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AHORA);
  });
  afterEach(() => vi.useRealTimers());

  it('CA-17: dar Docente a quien nunca fue docente crea el perfil con código, fecha de hoy y cursos, junto con el rol', async () => {
    const { repositorio, tx, transaction, orden } = crearEscritura({
      codigosExistentes: ['DOC-2026-001', 'DOC-2026-007'],
    });

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({
        agregar: [Rol.DOCENTE],
        perfilesAActivar: ['Docente'],
        cursosIds: ['curso-1', 'curso-2'],
      }),
    );

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.docente.findMany).toHaveBeenCalledWith({
      where: { codigo_docente: { startsWith: 'DOC-2026-' } },
      select: { codigo_docente: true },
    });
    expect(tx.docente.create).toHaveBeenCalledWith({
      data: {
        persona_id: 'persona-1',
        codigo_docente: 'DOC-2026-008',
        fecha_ingreso: HOY_LIMA,
        activo: true,
      },
      select: { id: true },
    });
    expect(tx.docente_componente.createMany).toHaveBeenCalledWith({
      data: [
        { docente_id: 'doc-nuevo', componente_curricular_id: 'curso-1' },
        { docente_id: 'doc-nuevo', componente_curricular_id: 'curso-2' },
      ],
      skipDuplicates: true,
    });
    expect(tx.cuenta_rol.createMany).toHaveBeenCalledTimes(1);
    expect(orden).toEqual([
      'bloqueo',
      'roles',
      'crear',
      'docente-buscar',
      'cursos-validar',
      'docente-codigos',
      'docente-crear',
      'cursos-crear',
    ]);
  });

  it('CA-17: el primer docente del año recibe la secuencia 001 y sin cursos no escribe cursos', async () => {
    const { repositorio, tx } = crearEscritura();

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ agregar: [Rol.DOCENTE], perfilesAActivar: ['Docente'] }),
    );

    expect(tx.docente.create.mock.calls[0][0].data.codigo_docente).toBe('DOC-2026-001');
    expect(tx.docente_componente.createMany).not.toHaveBeenCalled();
    expect(tx.componente_curricular.findMany).not.toHaveBeenCalled();
  });

  it('CA-17: un código de docente repetido por carrera sale como 409 y no deja nada escrito', async () => {
    const { repositorio, tx, confirmadas } = crearEscritura();
    tx.docente.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'prueba',
      }),
    );

    const intento = repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ agregar: [Rol.DOCENTE], perfilesAActivar: ['Docente'] }),
    );

    await expect(intento).rejects.toBeInstanceOf(ConflictException);
    expect(confirmadas()).toEqual([]);
  });

  it('CA-17: un curso que no existe sale como 404 y uno de un área no vigente como 400', async () => {
    const faltante = crearEscritura({ componentes: [{ id: 'curso-1', area_curricular: null }] });
    const intentoFaltante = faltante.repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({
        agregar: [Rol.DOCENTE],
        perfilesAActivar: ['Docente'],
        cursosIds: ['curso-1', 'curso-2'],
      }),
    );
    await expect(intentoFaltante).rejects.toBeInstanceOf(NotFoundException);
    expect(faltante.tx.docente.create).not.toHaveBeenCalled();

    const noVigente = crearEscritura({
      componentes: [{ id: 'curso-1', area_curricular: { vigencia: false } }],
    });
    const intentoNoVigente = noVigente.repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ agregar: [Rol.DOCENTE], perfilesAActivar: ['Docente'], cursosIds: ['curso-1'] }),
    );
    await expect(intentoNoVigente).rejects.toBeInstanceOf(BadRequestException);
    expect(noVigente.tx.docente.create).not.toHaveBeenCalled();
  });

  it('CA-18: dar Apoderado a quien nunca fue apoderado crea el perfil enlazado a la persona', async () => {
    const { repositorio, tx } = crearEscritura();

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ agregar: [Rol.APODERADO], perfilesAActivar: ['Apoderado'] }),
    );

    expect(tx.apoderado.findFirst).toHaveBeenCalledWith({
      where: { persona_id: 'persona-1' },
      orderBy: [
        { fecha_eliminacion: { sort: 'desc', nulls: 'first' } },
        { fecha_creacion: 'desc' },
      ],
      select: { id: true, fecha_eliminacion: true },
    });
    expect(tx.apoderado.create).toHaveBeenCalledWith({ data: { persona_id: 'persona-1' } });
    expect(tx.apoderado.update).not.toHaveBeenCalled();
  });

  it('CA-19b: dar Docente a quien tiene un perfil dado de baja lo reactiva, con el mismo código y los cursos elegidos', async () => {
    const { repositorio, tx } = crearEscritura({ docente: DOCENTE_DE_BAJA });

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({
        agregar: [Rol.DOCENTE],
        perfilesAActivar: ['Docente'],
        cursosIds: ['curso-1', 'curso-2'],
      }),
    );

    expect(tx.docente.create).not.toHaveBeenCalled();
    expect(tx.docente.findMany).not.toHaveBeenCalled();
    expect(tx.docente.update).toHaveBeenCalledWith({
      where: { id: 'doc-1' },
      data: {
        activo: true,
        fecha_eliminacion: null,
        fecha_ingreso: HOY_LIMA,
        fecha_modificacion: AHORA,
      },
    });
    expect(tx.docente_componente.deleteMany).toHaveBeenCalledWith({
      where: {
        docente_id: 'doc-1',
        componente_curricular_id: { notIn: ['curso-1', 'curso-2'] },
        asignacion_curso: { none: {} },
      },
    });
    expect(tx.docente_componente.createMany).toHaveBeenCalledWith({
      data: [
        { docente_id: 'doc-1', componente_curricular_id: 'curso-1' },
        { docente_id: 'doc-1', componente_curricular_id: 'curso-2' },
      ],
      skipDuplicates: true,
    });
  });

  it('CA-19b: dar Apoderado a quien tiene un perfil dado de baja lo reactiva sin crear otra fila', async () => {
    const { repositorio, tx } = crearEscritura({ apoderado: APODERADO_DE_BAJA });

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ agregar: [Rol.APODERADO], perfilesAActivar: ['Apoderado'] }),
    );

    expect(tx.apoderado.create).not.toHaveBeenCalled();
    expect(tx.apoderado.update).toHaveBeenCalledWith({
      where: { id: 'ap-1' },
      data: { fecha_eliminacion: null, fecha_modificacion: AHORA },
    });
  });

  it('CA-19b: no crea un segundo perfil ni toca el que ya está vigente', async () => {
    const { repositorio, tx } = crearEscritura({
      docente: { id: 'doc-1', fecha_eliminacion: null },
      apoderado: { id: 'ap-1', fecha_eliminacion: null },
    });

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({
        agregar: [Rol.DOCENTE, Rol.APODERADO],
        perfilesAActivar: ['Docente', 'Apoderado'],
        cursosIds: ['curso-1'],
      }),
    );

    for (const escritura of [
      tx.docente.create,
      tx.docente.update,
      tx.docente_componente.deleteMany,
      tx.docente_componente.createMany,
      tx.apoderado.create,
      tx.apoderado.update,
    ]) {
      expect(escritura).not.toHaveBeenCalled();
    }
  });

  it('CA-19: quitar Docente y Apoderado los da de baja de forma lógica, sin borrar filas ni cursos', async () => {
    const { repositorio, tx } = crearEscritura();

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({
        quitar: [Rol.DOCENTE, Rol.APODERADO],
        perfilesADarDeBaja: ['Docente', 'Apoderado'],
      }),
    );

    expect(tx.docente.updateMany).toHaveBeenCalledWith({
      where: { persona_id: 'persona-1', fecha_eliminacion: null },
      data: { activo: false, fecha_eliminacion: AHORA, fecha_modificacion: AHORA },
    });
    expect(tx.apoderado.updateMany).toHaveBeenCalledWith({
      where: { persona_id: 'persona-1', fecha_eliminacion: null },
      data: { fecha_eliminacion: AHORA, fecha_modificacion: AHORA },
    });
    expect(tx.docente_componente.deleteMany).not.toHaveBeenCalled();
  });

  it('CA-19: solo da de baja el perfil indicado', async () => {
    const { repositorio, tx } = crearEscritura();

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ quitar: [Rol.APODERADO], perfilesADarDeBaja: ['Apoderado'] }),
    );

    expect(tx.apoderado.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.docente.updateMany).not.toHaveBeenCalled();
  });

  it('CA-19: si la baja del perfil falla, el rol Administrador agregado en el mismo pedido no queda', async () => {
    const { repositorio, tx, confirmadas } = crearEscritura({
      docente: { id: 'doc-1', fecha_eliminacion: null },
    });
    tx.docente.updateMany.mockRejectedValue(new Error('fallo al dar de baja'));

    const intento = repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({
        agregar: [Rol.ADMINISTRADOR],
        quitar: [Rol.DOCENTE],
        perfilesADarDeBaja: ['Docente'],
      }),
    );

    await expect(intento).rejects.toThrow('fallo al dar de baja');
    expect(tx.cuenta_rol.createMany).toHaveBeenCalledTimes(1);
    expect(confirmadas()).toEqual([]);
  });

  it('CA-20: antes de escribir vuelve a comprobar las clases y rechaza con 422 y cantidad si se asignaron entre la lectura y la escritura', async () => {
    const { repositorio, tx, confirmadas } = crearEscritura({
      docente: { id: 'doc-1', fecha_eliminacion: null },
      bloqueos: { clases: 3 },
    });

    const intento = repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({
        agregar: [Rol.ADMINISTRADOR],
        quitar: [Rol.DOCENTE],
        perfilesADarDeBaja: ['Docente'],
      }),
    );

    await expect(intento).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(intento).rejects.toMatchObject({
      response: {
        message: MENSAJE_CAMBIO_ROLES_RECHAZADO,
        codigo: CODIGO_CAMBIO_ROLES_RECHAZADO,
        detalle: [
          { rol: Rol.DOCENTE, motivo: MotivoRechazo.DOCENTE_CON_CLASES_ASIGNADAS, cantidad: 3 },
        ],
      },
    });
    expect(tx.asignacion_curso.count).toHaveBeenCalledWith({
      where: {
        docente_id: 'doc-1',
        horario: { seccion_grado_anio: { anio_escolar: ANIO_NO_CERRADO } },
      },
    });
    expect(tx.docente.updateMany).not.toHaveBeenCalled();
    expect(confirmadas()).toEqual([]);
  });

  it('CA-24: la tutoría vigente de un año no cerrado se vuelve a comprobar y rechaza con DOCENTE_ES_TUTOR', async () => {
    const { repositorio, tx } = crearEscritura({
      docente: { id: 'doc-1', fecha_eliminacion: null },
      bloqueos: { tutorias: 1, clases: 2 },
    });

    const intento = repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ quitar: [Rol.DOCENTE], perfilesADarDeBaja: ['Docente'] }),
    );

    await expect(intento).rejects.toMatchObject({
      response: { detalle: [{ rol: Rol.DOCENTE, motivo: MotivoRechazo.DOCENTE_ES_TUTOR }] },
    });
    expect(tx.seccion_grado_anio.count).toHaveBeenCalledWith({
      where: { tutor_docente_id: 'doc-1', anio_escolar: ANIO_NO_CERRADO },
    });
  });

  it('CA-20: los estudiantes que solo tienen a este apoderado se vuelven a comprobar y rechazan con cantidad', async () => {
    const { repositorio, tx } = crearEscritura({ bloqueos: { estudiantes: 2 } });

    const intento = repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ quitar: [Rol.APODERADO], perfilesADarDeBaja: ['Apoderado'] }),
    );

    await expect(intento).rejects.toMatchObject({
      response: {
        detalle: [
          {
            rol: Rol.APODERADO,
            motivo: MotivoRechazo.APODERADO_UNICO_DE_ESTUDIANTES,
            cantidad: 2,
          },
        ],
      },
    });
    expect(tx.estudiante.count).toHaveBeenCalledWith({
      where: {
        fecha_eliminacion: null,
        estudiante_apoderado: {
          some: { apoderado: { persona_id: 'persona-1', fecha_eliminacion: null } },
          none: { apoderado: { persona_id: { not: 'persona-1' }, fecha_eliminacion: null } },
        },
      },
    });
    expect(tx.apoderado.updateMany).not.toHaveBeenCalled();
  });

  it('CA-20: si el docente no tiene perfil vigente no hay nada que bloquear y la baja no cuenta tutorías', async () => {
    const { repositorio, tx } = crearEscritura({ docente: null });

    await repositorio.aplicarRoles(
      'cuenta-1',
      'persona-1',
      cambio({ quitar: [Rol.DOCENTE], perfilesADarDeBaja: ['Docente'] }),
    );

    expect(tx.seccion_grado_anio.count).not.toHaveBeenCalled();
    expect(tx.docente.updateMany).toHaveBeenCalledTimes(1);
  });
});

describe('RepositorioRolesPrisma.listarAdministrativos', () => {
  function cuentaListada(roles: string[], estado: estado_cuenta = estado_cuenta.ACTIVA) {
    return {
      id: 'cuenta-1',
      correo_acceso: 'ana@colegio.edu.pe',
      estado,
      persona: {
        id: 'persona-1',
        nombres: 'Ana',
        apellido_paterno: 'Quispe',
        apellido_materno: null,
        dni: '12345678',
        fecha_nacimiento: new Date('2008-03-09T00:00:00.000Z'),
        genero: 'Femenino',
        telefono: '987654321',
        direccion: null,
      },
      cuenta_rol: roles.map((nombre) => ({ rol: { nombre } })),
    };
  }

  function crearListado(cuentas: unknown[]) {
    const findMany = vi.fn().mockResolvedValue(cuentas);
    const repositorio = new RepositorioRolesPrisma({ cuenta_usuario: { findMany } } as never);
    return { repositorio, findMany };
  }

  it('CA-12: lee en una sola consulta con todos los roles de la cuenta y la devuelve aplanada', async () => {
    const { repositorio, findMany } = crearListado([
      cuentaListada([Rol.DOCENTE, Rol.DIRECTOR], estado_cuenta.BLOQUEADA),
    ]);

    const filas = await repositorio.listarAdministrativos({});

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].select.cuenta_rol).toEqual({
      select: { rol: { select: { nombre: true } } },
    });
    expect(filas).toEqual([
      {
        personaId: 'persona-1',
        cuentaId: 'cuenta-1',
        nombres: 'Ana',
        apellidoPaterno: 'Quispe',
        apellidoMaterno: null,
        dni: '12345678',
        fechaNacimiento: '2008-03-09',
        genero: 'Femenino',
        telefono: '987654321',
        direccion: null,
        correoAcceso: 'ana@colegio.edu.pe',
        estadoCuenta: estado_cuenta.BLOQUEADA,
        estado: 'BLOQUEADO',
        roles: [Rol.DIRECTOR, Rol.DOCENTE],
      },
    ]);
  });

  it.each([
    [estado_cuenta.ACTIVA, 'ACTIVO'],
    [estado_cuenta.PENDIENTE, 'PENDIENTE'],
    [estado_cuenta.BLOQUEADA, 'BLOQUEADO'],
  ])('CA-68: una cuenta %s se muestra %s', async (cuenta, esperado) => {
    const { repositorio } = crearListado([cuentaListada([Rol.ADMINISTRADOR], cuenta)]);

    const [fila] = await repositorio.listarAdministrativos({});

    expect(fila.estado).toBe(esperado);
  });

  it('CA-23: la consulta pide solo las columnas de la persona que necesita la ficha', async () => {
    const { repositorio, findMany } = crearListado([]);

    await repositorio.listarAdministrativos({});

    expect(findMany.mock.calls[0][0].select.persona).toEqual({
      select: {
        id: true,
        nombres: true,
        apellido_paterno: true,
        apellido_materno: true,
        dni: true,
        fecha_nacimiento: true,
        genero: true,
        telefono: true,
        direccion: true,
      },
    });
  });

  it('CA-12: exige un vínculo con Director o Administrador, sin importar el estado, y excluye personas eliminadas', async () => {
    const { repositorio, findMany } = crearListado([]);

    await repositorio.listarAdministrativos({});

    const { where } = findMany.mock.calls[0][0];
    expect(where.persona).toEqual({ fecha_eliminacion: null });
    expect(where.cuenta_rol).toEqual({
      some: { rol: { nombre: { in: [Rol.DIRECTOR, Rol.ADMINISTRADOR] } } },
    });
    expect(where).not.toHaveProperty('estado');
    expect(where).not.toHaveProperty('OR');
  });

  it('CA-12: el filtro de rol exige ese rol y no el otro', async () => {
    const { repositorio, findMany } = crearListado([]);

    await repositorio.listarAdministrativos({ rol: Rol.ADMINISTRADOR });

    expect(findMany.mock.calls[0][0].where.cuenta_rol).toEqual({
      some: { rol: { nombre: Rol.ADMINISTRADOR } },
    });
  });

  it('CA-12: la búsqueda cubre nombres, apellidos, DNI y correo sin distinguir mayúsculas', async () => {
    const { repositorio, findMany } = crearListado([]);

    await repositorio.listarAdministrativos({ busqueda: ' Quispe ' });

    const coincide = { contains: 'Quispe', mode: 'insensitive' };
    expect(findMany.mock.calls[0][0].where.OR).toEqual([
      { correo_acceso: coincide },
      { persona: { nombres: coincide } },
      { persona: { apellido_paterno: coincide } },
      { persona: { apellido_materno: coincide } },
      { persona: { dni: coincide } },
    ]);
  });

  it('CA-12: una búsqueda en blanco no filtra', async () => {
    const { repositorio, findMany } = crearListado([]);

    await repositorio.listarAdministrativos({ busqueda: '   ' });

    expect(findMany.mock.calls[0][0].where).not.toHaveProperty('OR');
  });
});

describe('RepositorioRolesPrisma (alta de personas)', () => {
  function repositorioConCursos(cursos: object[]): RepositorioRolesPrisma {
    const findMany = vi.fn().mockResolvedValue(cursos);
    return new RepositorioRolesPrisma({ componente_curricular: { findMany } } as never);
  }

  it('CA-22: validarCursos acepta cursos existentes de áreas vigentes', async () => {
    const repositorio = repositorioConCursos([
      { id: 'curso-1', area_curricular: { vigencia: true } },
    ]);

    await expect(repositorio.validarCursos(['curso-1'])).resolves.toBeUndefined();
  });

  it('CA-22: validarCursos lanza 404 si algún curso no existe', async () => {
    const repositorio = repositorioConCursos([]);

    await expect(repositorio.validarCursos(['curso-1'])).rejects.toBeInstanceOf(NotFoundException);
  });

  it('CA-22: validarCursos lanza 400 si un curso es de un área no vigente', async () => {
    const repositorio = repositorioConCursos([
      { id: 'curso-1', area_curricular: { vigencia: false } },
    ]);

    await expect(repositorio.validarCursos(['curso-1'])).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('CA-13: existePersonaConDni consulta solo personas no eliminadas', async () => {
    const findFirst = vi.fn().mockResolvedValue({ id: 'persona-1' });
    const repositorio = new RepositorioRolesPrisma({ persona: { findFirst } } as never);

    expect(await repositorio.existePersonaConDni('12345678')).toBe(true);
    expect(findFirst).toHaveBeenCalledWith({
      where: { dni: '12345678', fecha_eliminacion: null },
      select: { id: true },
    });

    findFirst.mockResolvedValue(null);
    expect(await repositorio.existePersonaConDni('12345678')).toBe(false);
  });

  it('CA-23: existePersonaConDni puede excluir a la propia persona al cambiar su DNI', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const repositorio = new RepositorioRolesPrisma({ persona: { findFirst } } as never);

    expect(await repositorio.existePersonaConDni('12345678', 'persona-9')).toBe(false);
    expect(findFirst).toHaveBeenCalledWith({
      where: { dni: '12345678', fecha_eliminacion: null, id: { not: 'persona-9' } },
      select: { id: true },
    });
  });

  it('CA-13: correoDeAccesoEnUso busca el correo entre las cuentas y entre las personas vigentes', async () => {
    const findUnique = vi.fn().mockResolvedValue({ id: 'cuenta-1' });
    const findFirst = vi.fn().mockResolvedValue(null);
    const repositorio = new RepositorioRolesPrisma({
      cuenta_usuario: { findUnique },
      persona: { findFirst },
    } as never);

    expect(await repositorio.correoDeAccesoEnUso('ana@colegio.edu.pe')).toBe(true);
    expect(findUnique).toHaveBeenCalledWith({
      where: { correo_acceso: 'ana@colegio.edu.pe' },
      select: { id: true },
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: { correo: 'ana@colegio.edu.pe', fecha_eliminacion: null },
      select: { id: true },
    });

    findUnique.mockResolvedValue(null);
    expect(await repositorio.correoDeAccesoEnUso('ana@colegio.edu.pe')).toBe(false);
  });

  it('CA-26: un correo que ya es el de contacto de otra persona también cuenta como en uso', async () => {
    const repositorio = new RepositorioRolesPrisma({
      cuenta_usuario: { findUnique: vi.fn().mockResolvedValue(null) },
      persona: { findFirst: vi.fn().mockResolvedValue({ id: 'persona-7' }) },
    } as never);

    expect(await repositorio.correoDeAccesoEnUso('familia@correo.com')).toBe(true);
  });

  it('CA-13: crearPersona guarda los datos recortados y devuelve el id', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'persona-1' });
    const repositorio = new RepositorioRolesPrisma({ persona: { create } } as never);

    const creada = await repositorio.crearPersona({
      nombres: ' Ana María ',
      apellidoPaterno: 'Quispe ',
      dni: '12345678',
      fechaNacimiento: new Date('1985-05-12'),
      genero: 'Femenino',
      correo: 'ana@colegio.edu.pe',
    });

    expect(creada).toEqual({ id: 'persona-1' });
    expect(create).toHaveBeenCalledWith({
      data: {
        nombres: 'Ana María',
        apellido_paterno: 'Quispe',
        apellido_materno: null,
        dni: '12345678',
        fecha_nacimiento: new Date('1985-05-12'),
        genero: 'Femenino',
        direccion: null,
        telefono: null,
        correo: 'ana@colegio.edu.pe',
      },
      select: { id: true },
    });
  });

  it('eliminarPersona borra definitivamente la fila, sin borrado lógico', async () => {
    const del = vi.fn().mockResolvedValue({ id: 'persona-1' });
    const repositorio = new RepositorioRolesPrisma({ persona: { delete: del } } as never);

    await repositorio.eliminarPersona('persona-1');

    expect(del).toHaveBeenCalledWith({ where: { id: 'persona-1' } });
  });
});

describe('RepositorioRolesPrisma (datos de la ficha)', () => {
  const FILA_PERSONA = {
    id: 'persona-1',
    nombres: 'Ana',
    apellido_paterno: 'Quispe',
    apellido_materno: null,
    dni: '12345678',
    fecha_nacimiento: new Date('1985-05-12T00:00:00.000Z'),
    genero: 'Femenino',
    telefono: null,
    direccion: 'Av. Universitaria 1801',
  };

  describe('estadoParaEdicion', () => {
    function crear(persona: unknown) {
      const findFirst = vi.fn().mockResolvedValue(persona);
      const repositorio = new RepositorioRolesPrisma({ persona: { findFirst } } as never);
      return { repositorio, findFirst };
    }

    it('CA-23: devuelve null si la persona no existe o está eliminada', async () => {
      const { repositorio, findFirst } = crear(null);

      expect(await repositorio.estadoParaEdicion('persona-1')).toBeNull();
      expect(findFirst.mock.calls[0][0].where).toEqual({
        id: 'persona-1',
        fecha_eliminacion: null,
      });
    });

    it('CA-23: sin perfiles no hay perfil vigente', async () => {
      const { repositorio } = crear({ docente: null, apoderado: [], estudiante: [] });

      expect(await repositorio.estadoParaEdicion('persona-1')).toEqual({
        tienePerfilVigente: false,
      });
    });

    it('CA-23: un docente dado de baja no cuenta como perfil vigente', async () => {
      const { repositorio } = crear({
        docente: { fecha_eliminacion: new Date() },
        apoderado: [],
        estudiante: [],
      });

      expect(await repositorio.estadoParaEdicion('persona-1')).toEqual({
        tienePerfilVigente: false,
      });
    });

    it.each([
      ['docente vigente', { docente: { fecha_eliminacion: null }, apoderado: [], estudiante: [] }],
      ['apoderado vigente', { docente: null, apoderado: [{ id: 'ap-1' }], estudiante: [] }],
      ['estudiante vigente', { docente: null, apoderado: [], estudiante: [{ id: 'es-1' }] }],
    ])('CA-23: un %s es perfil vigente', async (_caso, persona) => {
      const { repositorio } = crear(persona);

      expect(await repositorio.estadoParaEdicion('persona-1')).toEqual({
        tienePerfilVigente: true,
      });
    });

    it('CA-23: apoderado y estudiante se leen solo si no están eliminados', async () => {
      const { repositorio, findFirst } = crear({ docente: null, apoderado: [], estudiante: [] });

      await repositorio.estadoParaEdicion('persona-1');

      const { select } = findFirst.mock.calls[0][0];
      expect(select.apoderado.where).toEqual({ fecha_eliminacion: null });
      expect(select.estudiante.where).toEqual({ fecha_eliminacion: null });
    });
  });

  describe('correoEnUsoPorOtro', () => {
    it('CA-38: cuenta como en uso un correo de acceso de otra cuenta o el correo de otra persona vigente', async () => {
      const findFirstCuenta = vi.fn().mockResolvedValue(null);
      const findFirstPersona = vi.fn().mockResolvedValue({ id: 'persona-7' });
      const repositorio = new RepositorioRolesPrisma({
        cuenta_usuario: { findFirst: findFirstCuenta },
        persona: { findFirst: findFirstPersona },
      } as never);

      expect(await repositorio.correoEnUsoPorOtro('nuevo@colegio.edu.pe', 'persona-1')).toBe(true);
      expect(findFirstCuenta).toHaveBeenCalledWith({
        where: { correo_acceso: 'nuevo@colegio.edu.pe', persona_id: { not: 'persona-1' } },
        select: { id: true },
      });
      expect(findFirstPersona).toHaveBeenCalledWith({
        where: {
          correo: 'nuevo@colegio.edu.pe',
          id: { not: 'persona-1' },
          fecha_eliminacion: null,
        },
        select: { id: true },
      });
    });

    it('CA-38: no cuenta el correo que ya es de la propia persona', async () => {
      const repositorio = new RepositorioRolesPrisma({
        cuenta_usuario: { findFirst: vi.fn().mockResolvedValue(null) },
        persona: { findFirst: vi.fn().mockResolvedValue(null) },
      } as never);

      expect(await repositorio.correoEnUsoPorOtro('ana@colegio.edu.pe', 'persona-1')).toBe(false);
    });
  });

  describe('actualizarDatosPersona', () => {
    it('CA-38: con correo de acceso actualiza la cuenta y el correo de la persona en una transacción', async () => {
      const update = vi.fn().mockResolvedValue(FILA_PERSONA);
      const updateMany = vi.fn().mockResolvedValue({ count: 1 });
      const tx = { persona: { update }, cuenta_usuario: { updateMany } };
      const transaccion = vi.fn().mockImplementation((cb: (t: unknown) => unknown) => cb(tx));
      const repositorio = new RepositorioRolesPrisma({ $transaction: transaccion } as never);

      await repositorio.actualizarDatosPersona('persona-1', {
        correoAcceso: 'nuevo@colegio.edu.pe',
      });

      expect(transaccion).toHaveBeenCalledTimes(1);
      expect(updateMany).toHaveBeenCalledWith({
        where: { persona_id: 'persona-1' },
        data: { correo_acceso: 'nuevo@colegio.edu.pe', fecha_modificacion: expect.any(Date) },
      });
      expect(update.mock.calls[0][0].data.correo).toBe('nuevo@colegio.edu.pe');
    });

    it('CA-38: si el correo se tomó a la vez (violación de unicidad) responde 409', async () => {
      const error = new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      });
      const repositorio = new RepositorioRolesPrisma({
        $transaction: vi.fn().mockRejectedValue(error),
      } as never);

      await expect(
        repositorio.actualizarDatosPersona('persona-1', { correoAcceso: 'nuevo@colegio.edu.pe' }),
      ).rejects.toThrow(ConflictException);
    });

    it('CA-23: escribe el DNI en su columna cuando se envía', async () => {
      const update = vi.fn().mockResolvedValue(FILA_PERSONA);
      const repositorio = new RepositorioRolesPrisma({ persona: { update } } as never);

      await repositorio.actualizarDatosPersona('persona-1', { dni: '87654321' });

      expect(update.mock.calls[0][0].data.dni).toBe('87654321');
    });

    it('CA-23: escribe solo los campos enviados, actualiza la fecha de modificación y devuelve la ficha', async () => {
      const update = vi.fn().mockResolvedValue(FILA_PERSONA);
      const repositorio = new RepositorioRolesPrisma({ persona: { update } } as never);

      const ficha = await repositorio.actualizarDatosPersona('persona-1', {
        telefono: null,
        nombres: 'Ana',
      });

      const llamada = update.mock.calls[0][0];
      expect(llamada.where).toEqual({ id: 'persona-1' });
      // Prisma ignora las claves undefined: solo cuentan las que llevan un valor.
      const escritas = Object.entries(llamada.data).filter(([, valor]) => valor !== undefined);
      expect(escritas.map(([columna]) => columna).sort()).toEqual([
        'fecha_modificacion',
        'nombres',
        'telefono',
      ]);
      expect(llamada.data.telefono).toBeNull();
      expect(llamada.data.fecha_modificacion).toBeInstanceOf(Date);
      expect(ficha).toEqual({
        personaId: 'persona-1',
        nombres: 'Ana',
        apellidoPaterno: 'Quispe',
        apellidoMaterno: null,
        dni: '12345678',
        fechaNacimiento: '1985-05-12',
        genero: 'Femenino',
        telefono: null,
        direccion: 'Av. Universitaria 1801',
      });
    });

    it('CA-23: si la persona se elimina antes de escribir (P2025) lanza 404 con el mensaje de la persona inexistente', async () => {
      const update = vi.fn().mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('No record found', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
      const repositorio = new RepositorioRolesPrisma({ persona: { update } } as never);

      const intento = repositorio.actualizarDatosPersona('persona-1', { nombres: 'Ana' });

      await expect(intento).rejects.toBeInstanceOf(NotFoundException);
      await expect(intento).rejects.toThrow('La persona no existe');
    });

    it('CA-23: cualquier otro error de la escritura se propaga sin convertirlo en 404', async () => {
      const fallo = new Error('caída de la base de datos');
      const update = vi.fn().mockRejectedValue(fallo);
      const repositorio = new RepositorioRolesPrisma({ persona: { update } } as never);

      await expect(
        repositorio.actualizarDatosPersona('persona-1', { nombres: 'Ana' }),
      ).rejects.toBe(fallo);
    });

    it('CA-23: traduce cada campo a su columna (incluido el DNI) y no toca el correo si no se envía correoAcceso', async () => {
      const update = vi.fn().mockResolvedValue(FILA_PERSONA);
      const repositorio = new RepositorioRolesPrisma({ persona: { update } } as never);
      const fecha = new Date('1990-01-02');

      await repositorio.actualizarDatosPersona('persona-1', {
        nombres: 'A',
        dni: '12345678',
        apellidoPaterno: 'B',
        apellidoMaterno: 'C',
        fechaNacimiento: fecha,
        genero: 'D',
        telefono: 'E',
        direccion: 'F',
      });

      const { data } = update.mock.calls[0][0];
      expect(data).toMatchObject({
        nombres: 'A',
        dni: '12345678',
        apellido_paterno: 'B',
        apellido_materno: 'C',
        fecha_nacimiento: fecha,
        genero: 'D',
        telefono: 'E',
        direccion: 'F',
      });
      expect(data.correo).toBeUndefined();
    });
  });
});
