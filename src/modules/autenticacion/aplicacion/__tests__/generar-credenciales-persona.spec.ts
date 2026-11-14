/**
 * @fileoverview Pruebas unitarias para la generación de credenciales iniciales para personas.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Valida la creación de cuentas temporales en estado PENDIENTE
 * y el despacho del correo.
 */
import { describe, expect, it, vi } from 'vitest';
import { ConflictException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { estado_cuenta } from '@prisma/client';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { AutenticacionService } from '../autenticacion.service.js';
import type { RepositorioCuentas } from '../../dominio/puertos/repositorio-cuentas.js';
import { RevocacionTokens } from '../revocacion-tokens.js';

function crearServicioConMocks() {
  const personaMock = {
    id: 'per-1',
    nombres: 'María',
    apellido_paterno: 'García',
    apellido_materno: 'Rosas',
    correo: 'maria.garcia@colegio.edu.pe',
  };

  const rolMock = {
    id: 'rol-doc-1',
    nombre: Rol.DOCENTE,
  };

  const prisma = {
    persona: {
      findUnique: vi.fn().mockResolvedValue(personaMock),
    },
    cuenta_usuario: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'cta-1', estado: estado_cuenta.PENDIENTE }),
    },
    cuenta_rol: {
      create: vi.fn().mockResolvedValue({ id: 'cta-rol-1' }),
    },
    rol: {
      findFirst: vi.fn().mockResolvedValue(rolMock),
    },
    $transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => {
      return cb(prisma);
    }),
  };

  const mailService = {
    enviarCredencialesIniciales: vi.fn().mockResolvedValue({ exito: true }),
  };

  const servicio = new AutenticacionService(
    prisma as unknown as PrismaService,
    {} as unknown as JwtService,
    mailService as unknown as MailService,
    { registrar: vi.fn() } as unknown as AuditoriaService,
    new RevocacionTokens(),
    {} as unknown as RepositorioCuentas,
  );

  return { servicio, prisma, mailService, personaMock, rolMock };
}

describe('AutenticacionService: generarCredencialesPersona', () => {
  it('genera cuenta temporal en estado PENDIENTE y despacha correo de bienvenida', async () => {
    const { servicio, prisma, mailService } = crearServicioConMocks();

    const resultado = await servicio.generarCredencialesPersona({
      personaId: 'per-1',
      correoAcceso: 'maria.garcia@colegio.edu.pe',
      rolNombre: Rol.DOCENTE,
    });

    expect(resultado.cuentaUsuarioId).toBe('cta-1');
    expect(resultado.correoAcceso).toBe('maria.garcia@colegio.edu.pe');
    expect(resultado.mensaje).toContain('Credenciales generadas y enviadas exitosamente');
    expect(resultado).not.toHaveProperty('contrasenaTemporal');
    expect(mailService.enviarCredencialesIniciales).toHaveBeenCalled();

    // Validar que se creó la cuenta en estado PENDIENTE
    expect(prisma.cuenta_usuario.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          persona_id: 'per-1',
          correo_acceso: 'maria.garcia@colegio.edu.pe',
          estado: estado_cuenta.PENDIENTE,
          correo_confirmado: true,
        }),
      }),
    );

    // Validar que se asignó el rol
    expect(prisma.cuenta_rol.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          cuenta_usuario_id: 'cta-1',
          rol_id: 'rol-doc-1',
        },
      }),
    );

    // Validar que se envió el correo con la contraseña temporal
    expect(mailService.enviarCredencialesIniciales).toHaveBeenCalledWith(
      expect.objectContaining({
        destinatario: 'maria.garcia@colegio.edu.pe',
        nombrePersona: 'María García',
        correoAcceso: 'maria.garcia@colegio.edu.pe',
        contrasenaTemporal: expect.any(String),
        rol: Rol.DOCENTE,
      }),
    );
  });

  it('lanza NotFoundException si la persona no existe en la base de datos', async () => {
    const { servicio, prisma } = crearServicioConMocks();
    prisma.persona.findUnique.mockResolvedValue(null);

    await expect(
      servicio.generarCredencialesPersona({
        personaId: 'per-inexistente',
        correoAcceso: 'nuevo@colegio.edu.pe',
        rolNombre: Rol.DOCENTE,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('lanza ConflictException si la persona ya posee una cuenta de acceso', async () => {
    const { servicio, prisma } = crearServicioConMocks();
    prisma.cuenta_usuario.findUnique.mockResolvedValueOnce({ id: 'cta-existente' });

    await expect(
      servicio.generarCredencialesPersona({
        personaId: 'per-1',
        correoAcceso: 'maria.garcia@colegio.edu.pe',
        rolNombre: Rol.DOCENTE,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('lanza ConflictException si el correo ya está en uso por otra cuenta', async () => {
    const { servicio, prisma } = crearServicioConMocks();
    // Primera llamada (buscar por personaId) devuelve null;
    // segunda llamada (buscar por correo) devuelve cuenta existente
    prisma.cuenta_usuario.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'cta-otro' });

    await expect(
      servicio.generarCredencialesPersona({
        personaId: 'per-1',
        correoAcceso: 'repetido@colegio.edu.pe',
        rolNombre: Rol.DOCENTE,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('lanza InternalServerErrorException si el rol solicitado no existe', async () => {
    const { servicio, prisma } = crearServicioConMocks();
    prisma.rol.findFirst.mockResolvedValue(null);

    await expect(
      servicio.generarCredencialesPersona({
        personaId: 'per-1',
        correoAcceso: 'maria.garcia@colegio.edu.pe',
        rolNombre: Rol.DOCENTE,
      }),
    ).rejects.toThrow(InternalServerErrorException);
  });
});
