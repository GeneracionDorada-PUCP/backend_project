/**
 * @description Pruebas del caso de uso que edita los datos de una persona sin perfil: rechaza el cuerpo
 * vacío, la persona inexistente y la que tiene un perfil vigente, y solo escribe lo enviado.
 */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { DatosFichaPersona } from '../../dominio/puertos/repositorio-personas.js';
import type { RepositorioPersonas } from '../../dominio/puertos/repositorio-personas.js';
import { ActualizarPersonaService } from '../actualizar-persona.service.js';

const FICHA: DatosFichaPersona = {
  personaId: 'persona-1',
  nombres: 'Ana',
  apellidoPaterno: 'Quispe',
  apellidoMaterno: null,
  dni: '12345678',
  fechaNacimiento: '1985-05-12',
  genero: 'Femenino',
  telefono: '987654321',
  direccion: null,
};

function crearServicio(estado: { tienePerfilVigente: boolean } | null) {
  const estadoParaEdicion = vi.fn().mockResolvedValue(estado);
  const actualizarDatosPersona = vi.fn().mockResolvedValue(FICHA);
  const existePersonaConDni = vi.fn().mockResolvedValue(false);
  const correoEnUsoPorOtro = vi.fn().mockResolvedValue(false);
  const repositorio = {
    estadoParaEdicion,
    actualizarDatosPersona,
    existePersonaConDni,
    correoEnUsoPorOtro,
  } as unknown as RepositorioPersonas;
  return {
    servicio: new ActualizarPersonaService(repositorio),
    estadoParaEdicion,
    actualizarDatosPersona,
    existePersonaConDni,
    correoEnUsoPorOtro,
  };
}

describe('ActualizarPersonaService.actualizar', () => {
  it('CA-23: actualiza solo los campos enviados y devuelve la ficha actualizada', async () => {
    const { servicio, actualizarDatosPersona } = crearServicio({ tienePerfilVigente: false });

    const ficha = await servicio.actualizar('persona-1', {
      telefono: '987654321',
      direccion: null,
    });

    expect(ficha).toBe(FICHA);
    expect(actualizarDatosPersona).toHaveBeenCalledWith('persona-1', {
      telefono: '987654321',
      direccion: null,
    });
  });

  it('CA-23: ignora los campos no enviados (undefined)', async () => {
    const { servicio, actualizarDatosPersona } = crearServicio({ tienePerfilVigente: false });

    await servicio.actualizar('persona-1', { nombres: 'Ana', telefono: undefined });

    expect(actualizarDatosPersona).toHaveBeenCalledWith('persona-1', { nombres: 'Ana' });
  });

  it('CA-23: un cuerpo sin campos es 400 y no consulta ni escribe', async () => {
    const { servicio, estadoParaEdicion, actualizarDatosPersona } = crearServicio({
      tienePerfilVigente: false,
    });

    await expect(servicio.actualizar('persona-1', {})).rejects.toBeInstanceOf(BadRequestException);
    await expect(servicio.actualizar('persona-1', { genero: undefined })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(estadoParaEdicion).not.toHaveBeenCalled();
    expect(actualizarDatosPersona).not.toHaveBeenCalled();
  });

  it('CA-23: una persona inexistente o eliminada es 404', async () => {
    const { servicio, actualizarDatosPersona } = crearServicio(null);

    await expect(servicio.actualizar('persona-1', { nombres: 'Ana' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(actualizarDatosPersona).not.toHaveBeenCalled();
  });

  it('CA-23: una persona con perfil vigente es 409 con el mensaje que indica su pestaña', async () => {
    const { servicio, actualizarDatosPersona } = crearServicio({ tienePerfilVigente: true });

    const intento = servicio.actualizar('persona-1', { nombres: 'Ana' });

    await expect(intento).rejects.toBeInstanceOf(ConflictException);
    await expect(intento).rejects.toThrow(
      'Esta persona tiene perfil de docente, estudiante o apoderado: edítela desde su pestaña.',
    );
    expect(actualizarDatosPersona).not.toHaveBeenCalled();
  });

  it('CA-23: un DNI nuevo libre se comprueba contra las demás personas y se escribe', async () => {
    const { servicio, actualizarDatosPersona, existePersonaConDni } = crearServicio({
      tienePerfilVigente: false,
    });

    await servicio.actualizar('persona-1', { dni: '87654321' });

    expect(existePersonaConDni).toHaveBeenCalledWith('87654321', 'persona-1');
    expect(actualizarDatosPersona).toHaveBeenCalledWith('persona-1', { dni: '87654321' });
  });

  it('CA-23: un DNI que ya tiene otra persona vigente es 409 y no escribe', async () => {
    const { servicio, actualizarDatosPersona, existePersonaConDni } = crearServicio({
      tienePerfilVigente: false,
    });
    existePersonaConDni.mockResolvedValue(true);

    const intento = servicio.actualizar('persona-1', { dni: '87654321' });

    await expect(intento).rejects.toBeInstanceOf(ConflictException);
    await expect(intento).rejects.toThrow('Ya existe otra persona registrada con ese DNI');
    expect(actualizarDatosPersona).not.toHaveBeenCalled();
  });

  it('CA-23: sin DNI en el cuerpo no consulta duplicados', async () => {
    const { servicio, existePersonaConDni } = crearServicio({ tienePerfilVigente: false });

    await servicio.actualizar('persona-1', { nombres: 'Ana' });

    expect(existePersonaConDni).not.toHaveBeenCalled();
  });

  it('CA-38: cambia el correo de acceso normalizado cuando nadie más lo usa', async () => {
    const { servicio, actualizarDatosPersona, correoEnUsoPorOtro } = crearServicio({
      tienePerfilVigente: false,
    });

    await servicio.actualizar('persona-1', { correoAcceso: ' Nuevo@Colegio.edu.pe ' });

    expect(correoEnUsoPorOtro).toHaveBeenCalledWith('nuevo@colegio.edu.pe', 'persona-1');
    expect(actualizarDatosPersona).toHaveBeenCalledWith('persona-1', {
      correoAcceso: 'nuevo@colegio.edu.pe',
    });
  });

  it('CA-38: un correo que ya es de otra persona o cuenta responde 409 sin escribir', async () => {
    const { servicio, actualizarDatosPersona, correoEnUsoPorOtro } = crearServicio({
      tienePerfilVigente: false,
    });
    correoEnUsoPorOtro.mockResolvedValue(true);

    await expect(
      servicio.actualizar('persona-1', { correoAcceso: 'otro@colegio.edu.pe' }),
    ).rejects.toThrow('Ese correo ya pertenece a otra persona o cuenta');
    expect(actualizarDatosPersona).not.toHaveBeenCalled();
  });

  it('CA-38: sin enviar correo no consulta si está en uso', async () => {
    const { servicio, correoEnUsoPorOtro } = crearServicio({ tienePerfilVigente: false });

    await servicio.actualizar('persona-1', { telefono: '987654321' });

    expect(correoEnUsoPorOtro).not.toHaveBeenCalled();
  });
});
