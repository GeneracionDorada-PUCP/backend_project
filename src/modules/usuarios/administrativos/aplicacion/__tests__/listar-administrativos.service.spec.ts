/**
 * @description Pruebas del caso de uso del listado de Director y Administradores: pasa el filtro al
 * puerto y calcula el resumen de cuentas activas sin depender del filtro.
 */
import { describe, expect, it, vi } from 'vitest';
import { Rol, type RolTipo } from '../../../../../common/constants/roles.constants.js';
import type {
  FilaAdministrativo,
  RepositorioAdministrativos,
} from '../../../personas/dominio/puertos/repositorio-administrativos.js';
import { ListarAdministrativosService } from '../listar-administrativos.service.js';

function fila(
  id: string,
  roles: RolTipo[],
  estadoCuenta: FilaAdministrativo['estadoCuenta'] = 'ACTIVA',
): FilaAdministrativo {
  return {
    personaId: `p-${id}`,
    cuentaId: `c-${id}`,
    nombres: 'Ana',
    apellidoPaterno: 'Pérez',
    apellidoMaterno: null,
    dni: '12345678',
    fechaNacimiento: '1985-05-12',
    genero: 'Femenino',
    telefono: null,
    direccion: null,
    correoAcceso: `${id}@colegio.edu.pe`,
    estadoCuenta,
    estado: 'ACTIVO',
    roles,
  };
}

/** Doble del puerto: devuelve todas las filas sin filtro y solo las indicadas cuando hay filtro. */
function crearServicio(todas: FilaAdministrativo[], filtradas: FilaAdministrativo[] = todas) {
  const listarAdministrativos = vi
    .fn()
    .mockImplementation((filtro: object) =>
      Promise.resolve(Object.keys(filtro).length === 0 ? todas : filtradas),
    );
  const repositorio = { listarAdministrativos } as unknown as RepositorioAdministrativos;
  return { servicio: new ListarAdministrativosService(repositorio), listarAdministrativos };
}

describe('ListarAdministrativosService.listar', () => {
  it('CA-12: una persona Director y Docente cuenta como director y se lista con sus dos roles', async () => {
    const { servicio } = crearServicio([
      fila('1', [Rol.DIRECTOR, Rol.DOCENTE]),
      fila('2', [Rol.ADMINISTRADOR]),
    ]);

    const resultado = await servicio.listar({});

    expect(resultado.items[0].roles).toEqual([Rol.DIRECTOR, Rol.DOCENTE]);
    expect(resultado.resumen).toEqual({ directores: 1, administradores: 1 });
  });

  it('CA-12: el resumen solo cuenta cuentas activas (ACTIVA o PENDIENTE), pero la lista muestra todas', async () => {
    const { servicio } = crearServicio([
      fila('1', [Rol.DIRECTOR], 'ACTIVA'),
      fila('2', [Rol.DIRECTOR], 'BLOQUEADA'),
      fila('3', [Rol.ADMINISTRADOR], 'PENDIENTE'),
      fila('4', [Rol.ADMINISTRADOR], 'BLOQUEADA'),
    ]);

    const resultado = await servicio.listar({});

    expect(resultado.items).toHaveLength(4);
    expect(resultado.resumen).toEqual({ directores: 1, administradores: 1 });
  });

  it('CA-12: sin filtro lee una sola vez y usa esa lectura para el resumen', async () => {
    const { servicio, listarAdministrativos } = crearServicio([fila('1', [Rol.DIRECTOR])]);

    await servicio.listar({});

    expect(listarAdministrativos).toHaveBeenCalledTimes(1);
  });

  it('CA-12: pasa el filtro de rol y búsqueda al puerto y el resumen no depende de él', async () => {
    const director = fila('1', [Rol.DIRECTOR]);
    const { servicio, listarAdministrativos } = crearServicio(
      [director, fila('2', [Rol.ADMINISTRADOR])],
      [director],
    );

    const resultado = await servicio.listar({ busqueda: 'PEREZ', rol: Rol.DIRECTOR });

    expect(listarAdministrativos).toHaveBeenCalledWith({ busqueda: 'PEREZ', rol: Rol.DIRECTOR });
    expect(listarAdministrativos).toHaveBeenCalledTimes(2);
    expect(resultado.items).toEqual([director]);
    expect(resultado.resumen).toEqual({ directores: 1, administradores: 1 });
  });
});
