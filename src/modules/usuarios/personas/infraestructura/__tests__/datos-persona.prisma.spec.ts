/**
 * @description Pruebas de la escritura compartida de los datos de una persona: validación del DNI, del correo y de la
 * cuenta, y el `update` con los nombres de columna de la base.
 */
import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { escribirDatosDePersona, validarDniLibre } from '../datos-persona.prisma.js';

function crearTx(
  opciones: {
    otraPersonaConCorreo?: boolean;
    cuenta?: { id: string; correo_acceso: string } | null;
    otraCuentaConCorreo?: boolean;
  } = {},
) {
  const persona = {
    findFirst: vi.fn().mockResolvedValue(opciones.otraPersonaConCorreo ? { id: 'otra' } : null),
    update: vi.fn().mockResolvedValue({}),
  };
  const cuenta_usuario = {
    findUnique: vi.fn().mockResolvedValue(opciones.cuenta ?? null),
    findFirst: vi
      .fn()
      .mockResolvedValue(opciones.otraCuentaConCorreo ? { id: 'otra-cuenta' } : null),
    update: vi.fn().mockResolvedValue({}),
  };
  return { persona, cuenta_usuario, tx: { persona, cuenta_usuario } as never };
}

describe('validarDniLibre', () => {
  it('acepta un DNI que no tiene nadie', async () => {
    const prisma = { persona: { findFirst: vi.fn().mockResolvedValue(null) } };

    await expect(validarDniLibre(prisma as never, '12345678')).resolves.toBeUndefined();
    expect(prisma.persona.findFirst).toHaveBeenCalledWith({ where: { dni: '12345678' } });
  });

  it('rechaza con conflicto un DNI que ya es de otra persona', async () => {
    const prisma = { persona: { findFirst: vi.fn().mockResolvedValue({ id: 'p9' }) } };

    await expect(validarDniLibre(prisma as never, '12345678')).rejects.toThrow(
      new ConflictException("Ya existe una persona registrada con el DNI '12345678'"),
    );
  });
});

describe('escribirDatosDePersona', () => {
  it('sin cambios no escribe nada', async () => {
    const { persona, cuenta_usuario, tx } = crearTx();

    await escribirDatosDePersona(tx, 'p1', {});

    expect(persona.update).not.toHaveBeenCalled();
    expect(cuenta_usuario.update).not.toHaveBeenCalled();
  });

  it('escribe los datos con los nombres de columna de la base', async () => {
    const { persona, tx } = crearTx();
    const nacimiento = new Date('2010-05-12');

    await escribirDatosDePersona(tx, 'p1', {
      nombres: 'Ana',
      apellidoPaterno: 'Quispe',
      apellidoMaterno: null,
      dni: '12345678',
      fechaNacimiento: nacimiento,
      genero: 'Femenino',
      direccion: 'Av. Lima 1',
      telefono: '999888777',
    });

    expect(persona.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: {
        nombres: 'Ana',
        apellido_paterno: 'Quispe',
        apellido_materno: null,
        dni: '12345678',
        fecha_nacimiento: nacimiento,
        genero: 'Femenino',
        direccion: 'Av. Lima 1',
        telefono: '999888777',
      },
    });
  });

  it('un correo que ya tiene otra persona se rechaza y no se escribe nada', async () => {
    const { persona, tx } = crearTx({ otraPersonaConCorreo: true });

    await expect(escribirDatosDePersona(tx, 'p1', { correo: 'ana@x.pe' })).rejects.toThrow(
      new ConflictException("El correo 'ana@x.pe' ya se encuentra registrado para otra persona"),
    );
    expect(persona.update).not.toHaveBeenCalled();
  });

  it('un correo que ya es el acceso de otra cuenta se rechaza', async () => {
    const { tx } = crearTx({
      cuenta: { id: 'c1', correo_acceso: 'viejo@x.pe' },
      otraCuentaConCorreo: true,
    });

    await expect(escribirDatosDePersona(tx, 'p1', { correo: 'ana@x.pe' })).rejects.toThrow(
      new ConflictException("El correo 'ana@x.pe' ya pertenece a otra cuenta de usuario"),
    );
  });

  it('al cambiar el correo cambia también el acceso de la cuenta de esa persona', async () => {
    const { persona, cuenta_usuario, tx } = crearTx({
      cuenta: { id: 'c1', correo_acceso: 'viejo@x.pe' },
    });

    await escribirDatosDePersona(tx, 'p1', { correo: 'ana@x.pe' });

    expect(cuenta_usuario.findFirst).toHaveBeenCalledWith({
      where: { correo_acceso: 'ana@x.pe', id: { not: 'c1' } },
    });
    expect(cuenta_usuario.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { correo_acceso: 'ana@x.pe', fecha_modificacion: expect.any(Date) as Date },
    });
    expect(persona.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { correo: 'ana@x.pe' },
    });
  });

  it('si el acceso de la cuenta ya es ese correo no la toca', async () => {
    const { cuenta_usuario, tx } = crearTx({ cuenta: { id: 'c1', correo_acceso: 'ana@x.pe' } });

    await escribirDatosDePersona(tx, 'p1', { correo: 'ana@x.pe' });

    expect(cuenta_usuario.update).not.toHaveBeenCalled();
  });

  it('una persona sin cuenta (como un estudiante) cambia su correo sin sincronizar nada', async () => {
    const { persona, cuenta_usuario, tx } = crearTx({ cuenta: null });

    await escribirDatosDePersona(tx, 'p1', { correo: 'ana@x.pe' });

    expect(cuenta_usuario.findFirst).toHaveBeenCalledWith({ where: { correo_acceso: 'ana@x.pe' } });
    expect(cuenta_usuario.update).not.toHaveBeenCalled();
    expect(persona.update).toHaveBeenCalledTimes(1);
  });

  it('borrar el correo no hace ninguna comprobación', async () => {
    const { persona, cuenta_usuario, tx } = crearTx();

    await escribirDatosDePersona(tx, 'p1', { correo: null });

    expect(persona.findFirst).not.toHaveBeenCalled();
    expect(cuenta_usuario.findUnique).not.toHaveBeenCalled();
    expect(persona.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { correo: null } });
  });
});
