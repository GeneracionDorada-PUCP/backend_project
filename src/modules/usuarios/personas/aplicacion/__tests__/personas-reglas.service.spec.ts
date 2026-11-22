/**
 * @description Pruebas de las reglas del servicio de personas con repositorios falsos: qué se rechaza y qué delega.
 */
import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PerfilUsuarioEntity } from '../../dominio/perfil-usuario.entity.js';
import { TipoPersona } from '../../dominio/persona.types.js';
import type { RepositorioDirectorioPersonas } from '../../dominio/puertos/repositorio-directorio-personas.js';
import type { RepositorioPerfilUsuario } from '../../dominio/puertos/repositorio-perfil-usuario.js';
import { PersonasService } from '../personas.service.js';

const PERFIL = { id: 'c1', nombres: 'Ana' } as PerfilUsuarioEntity;

function crear(perfil: PerfilUsuarioEntity | null = PERFIL, contactoActualizado = true) {
  const directorio = {
    listar: vi.fn().mockResolvedValue([{ id: 'p1' }]),
    buscarPorDni: vi.fn().mockResolvedValue({ id: 'p1' }),
  };
  const perfiles = {
    perfilDeCuenta: vi.fn().mockResolvedValue(perfil),
    actualizarContacto: vi.fn().mockResolvedValue(contactoActualizado),
  };
  return {
    servicio: new PersonasService(
      directorio as unknown as RepositorioDirectorioPersonas,
      perfiles as unknown as RepositorioPerfilUsuario,
    ),
    directorio,
    perfiles,
  };
}

describe('PersonasService: directorio', () => {
  it('delega el filtro y el DNI en el repositorio', async () => {
    const { servicio, directorio } = crear();

    await servicio.listarPersonas({ buscar: 'ana', tipo: TipoPersona.DOCENTE });
    await servicio.buscarPorDni('12345678');

    expect(directorio.listar).toHaveBeenCalledWith({ buscar: 'ana', tipo: TipoPersona.DOCENTE });
    expect(directorio.buscarPorDni).toHaveBeenCalledWith('12345678');
  });
});

describe('PersonasService: perfil propio', () => {
  it('obtenerMiPerfil devuelve el perfil de la cuenta', async () => {
    expect(await crear().servicio.obtenerMiPerfil('c1')).toBe(PERFIL);
  });

  it('obtenerMiPerfil rechaza con 404 si la cuenta o la persona no existen', async () => {
    await expect(crear(null).servicio.obtenerMiPerfil('c1')).rejects.toThrow(
      new NotFoundException('Perfil de usuario no encontrado'),
    );
  });

  it('actualizarMiPerfil escribe el contacto y devuelve el perfil ya actualizado', async () => {
    const { servicio, perfiles } = crear();

    const resultado = await servicio.actualizarMiPerfil('c1', { telefono: '999888777' });

    expect(perfiles.actualizarContacto).toHaveBeenCalledWith('c1', { telefono: '999888777' });
    expect(perfiles.perfilDeCuenta).toHaveBeenCalledWith('c1');
    expect(resultado).toBe(PERFIL);
  });

  it('actualizarMiPerfil rechaza con 404 y no relee si no había a quién escribir', async () => {
    const { servicio, perfiles } = crear(PERFIL, false);

    await expect(servicio.actualizarMiPerfil('c1', { telefono: '1' })).rejects.toThrow(
      new NotFoundException('Perfil de usuario no encontrado'),
    );
    expect(perfiles.perfilDeCuenta).not.toHaveBeenCalled();
  });
});
