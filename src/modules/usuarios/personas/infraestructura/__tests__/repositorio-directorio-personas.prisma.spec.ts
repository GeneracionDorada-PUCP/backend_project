/**
 * @description Pruebas de las consultas del directorio de personas: filtros de búsqueda, de rol y de estado, y la
 * forma de la entidad de salida.
 */
import { describe, expect, it, vi } from 'vitest';
import { TipoPersona } from '../../dominio/persona.types.js';
import { RepositorioDirectorioPersonasPrisma } from '../repositorio-directorio-personas.prisma.js';

const REGISTRO = {
  id: 'p1',
  nombres: 'Ana',
  apellido_paterno: 'Quispe',
  apellido_materno: null,
  dni: '12345678',
  correo: null,
  telefono: null,
  docente: { id: 'd1', codigo_docente: 'DOC-1', activo: true },
  estudiante: [],
  apoderado: [{ id: 'a1' }],
  cuenta_usuario: { id: 'c1' },
};

function crear(registro: object | null = REGISTRO) {
  const persona = {
    findMany: vi.fn().mockResolvedValue(registro ? [registro] : []),
    findFirst: vi.fn().mockResolvedValue(registro),
  };
  return { repositorio: new RepositorioDirectorioPersonasPrisma({ persona } as never), persona };
}

function condiciones(persona: { findMany: ReturnType<typeof vi.fn> }): unknown[] {
  return (persona.findMany.mock.calls[0][0] as { where: { AND: unknown[] } }).where.AND;
}

describe('RepositorioDirectorioPersonasPrisma.listar', () => {
  it('sin filtros solo excluye a las personas eliminadas y ordena por apellidos y nombres', async () => {
    const { repositorio, persona } = crear();

    await repositorio.listar({});

    expect(condiciones(persona)).toEqual([{ fecha_eliminacion: null }]);
    expect(persona.findMany.mock.calls[0][0].orderBy).toEqual([
      { apellido_paterno: 'asc' },
      { apellido_materno: 'asc' },
      { nombres: 'asc' },
    ]);
  });

  it('el texto busca en nombres, apellidos, DNI y códigos de docente y de estudiante', async () => {
    const { repositorio, persona } = crear();

    await repositorio.listar({ buscar: ' Ana ' });

    const busqueda = condiciones(persona)[1] as { OR: unknown[] };
    expect(busqueda.OR).toHaveLength(6);
    expect(busqueda.OR[0]).toEqual({ nombres: { contains: 'Ana', mode: 'insensitive' } });
  });

  it('un texto en blanco no filtra', async () => {
    const { repositorio, persona } = crear();

    await repositorio.listar({ buscar: '   ' });

    expect(condiciones(persona)).toHaveLength(1);
  });

  it('el rol docente con estado filtra por el campo activo del docente', async () => {
    const { repositorio, persona } = crear();

    await repositorio.listar({ tipo: TipoPersona.DOCENTE, activo: false });

    expect(condiciones(persona)[1]).toEqual({ docente: { is: { activo: false } } });
  });

  it('el rol estudiante con estado filtra por el borrado lógico del estudiante', async () => {
    const { repositorio, persona } = crear();

    await repositorio.listar({ tipo: TipoPersona.ESTUDIANTE, activo: true });

    expect(condiciones(persona)[1]).toEqual({ estudiante: { some: { fecha_eliminacion: null } } });
  });

  it('el rol apoderado pide que tenga el perfil, sin importar el estado', async () => {
    const { repositorio, persona } = crear();

    await repositorio.listar({ tipo: TipoPersona.APODERADO, activo: true });

    expect(condiciones(persona)[1]).toEqual({ apoderado: { some: {} } });
  });

  it('solo el estado, sin rol, mira a docentes y estudiantes', async () => {
    const { repositorio, persona } = crear();

    await repositorio.listar({ activo: true });

    expect(condiciones(persona)[1]).toEqual({
      OR: [
        { docente: { is: { activo: true } } },
        { estudiante: { some: { fecha_eliminacion: null } } },
      ],
    });
  });

  it('arma los roles de perfil y la marca de cuenta de cada persona', async () => {
    const { repositorio } = crear();

    const [persona] = await repositorio.listar({});

    expect(persona.roles).toEqual(['docente', 'apoderado']);
    expect(persona.tiene_cuenta).toBe(true);
    expect(persona.estudiante).toBeNull();
  });
});

describe('RepositorioDirectorioPersonasPrisma.buscarPorDni', () => {
  it('busca por el DNI recortado entre las personas no eliminadas', async () => {
    const { repositorio, persona } = crear();

    const encontrada = await repositorio.buscarPorDni(' 12345678 ');

    expect(persona.findFirst.mock.calls[0][0].where).toEqual({
      dni: '12345678',
      fecha_eliminacion: null,
    });
    expect(encontrada?.id).toBe('p1');
  });

  it('devuelve null si no hay nadie con ese DNI', async () => {
    expect(await crear(null).repositorio.buscarPorDni('00000000')).toBeNull();
  });
});
