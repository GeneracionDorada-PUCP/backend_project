/**
 * @fileoverview Pruebas unitarias para la generación de credenciales iniciales para personas.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Valida la creación de cuentas temporales en estado PENDIENTE
 * y el despacho del correo.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { AutenticacionService } from '../autenticacion.service.js';
import { RevocacionTokens } from '../revocacion-tokens.js';
import { comoPuerto, crearCuentasSimuladas } from './cuentas-simuladas.js';

function crearServicioConMocks() {
  const cuentas = crearCuentasSimuladas();
  cuentas.buscarPersona.mockResolvedValue({
    id: 'per-1',
    nombres: 'María',
    apellidoPaterno: 'García',
  });
  cuentas.buscarRolPorNombre.mockResolvedValue({ id: 'rol-doc-1' });
  cuentas.crearCuentaTemporal.mockResolvedValue({ id: 'cta-1' });

  const mailService = {
    enviarCredencialesIniciales: vi.fn().mockResolvedValue({ exito: true }),
  };

  const servicio = new AutenticacionService(
    {} as unknown as JwtService,
    mailService as unknown as MailService,
    { registrar: vi.fn() } as unknown as AuditoriaService,
    new RevocacionTokens(),
    comoPuerto(cuentas),
  );

  return { servicio, cuentas, mailService };
}

describe('AutenticacionService: generarCredencialesPersona', () => {
  it('genera cuenta temporal en estado PENDIENTE y despacha correo de bienvenida', async () => {
    const { servicio, cuentas, mailService } = crearServicioConMocks();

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

    // La cuenta se crea con la persona, el correo, el rol y el hash de la contraseña temporal
    expect(cuentas.crearCuentaTemporal).toHaveBeenCalledExactlyOnceWith({
      personaId: 'per-1',
      correoAcceso: 'maria.garcia@colegio.edu.pe',
      contrasenaHash: expect.stringMatching(/^\$2[aby]\$/),
      rolId: 'rol-doc-1',
    });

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

  it('la contraseña temporal que se envía es la que corresponde al hash guardado', async () => {
    const { servicio, cuentas, mailService } = crearServicioConMocks();
    const bcrypt = (await import('bcrypt')).default;

    await servicio.generarCredencialesPersona({
      personaId: 'per-1',
      correoAcceso: 'maria.garcia@colegio.edu.pe',
      rolNombre: Rol.DOCENTE,
    });

    const { contrasenaHash } = cuentas.crearCuentaTemporal.mock.calls[0][0] as {
      contrasenaHash: string;
    };
    const { contrasenaTemporal } = mailService.enviarCredencialesIniciales.mock.calls[0][0] as {
      contrasenaTemporal: string;
    };
    expect(await bcrypt.compare(contrasenaTemporal, contrasenaHash)).toBe(true);
  });

  it('normaliza el correo (sin espacios y en minúsculas) antes de comprobarlo y guardarlo', async () => {
    const { servicio, cuentas } = crearServicioConMocks();

    await servicio.generarCredencialesPersona({
      personaId: 'per-1',
      correoAcceso: '  Maria.Garcia@Colegio.edu.pe ',
      rolNombre: Rol.DOCENTE,
    });

    expect(cuentas.correoEnUso).toHaveBeenCalledExactlyOnceWith('maria.garcia@colegio.edu.pe');
    expect(cuentas.crearCuentaTemporal).toHaveBeenCalledWith(
      expect.objectContaining({ correoAcceso: 'maria.garcia@colegio.edu.pe' }),
    );
  });

  it('lanza NotFoundException si la persona no existe en la base de datos', async () => {
    const { servicio, cuentas } = crearServicioConMocks();
    cuentas.buscarPersona.mockResolvedValue(null);

    await expect(
      servicio.generarCredencialesPersona({
        personaId: 'per-inexistente',
        correoAcceso: 'nuevo@colegio.edu.pe',
        rolNombre: Rol.DOCENTE,
      }),
    ).rejects.toThrow(NotFoundException);
    expect(cuentas.crearCuentaTemporal).not.toHaveBeenCalled();
  });

  it('lanza ConflictException si la persona ya posee una cuenta de acceso', async () => {
    const { servicio, cuentas } = crearServicioConMocks();
    cuentas.personaTieneCuenta.mockResolvedValue(true);

    await expect(
      servicio.generarCredencialesPersona({
        personaId: 'per-1',
        correoAcceso: 'maria.garcia@colegio.edu.pe',
        rolNombre: Rol.DOCENTE,
      }),
    ).rejects.toThrow(ConflictException);
    expect(cuentas.crearCuentaTemporal).not.toHaveBeenCalled();
  });

  it('lanza ConflictException si el correo ya está en uso por otra cuenta', async () => {
    const { servicio, cuentas } = crearServicioConMocks();
    cuentas.correoEnUso.mockResolvedValue(true);

    await expect(
      servicio.generarCredencialesPersona({
        personaId: 'per-1',
        correoAcceso: 'repetido@colegio.edu.pe',
        rolNombre: Rol.DOCENTE,
      }),
    ).rejects.toThrow(ConflictException);
    expect(cuentas.crearCuentaTemporal).not.toHaveBeenCalled();
  });

  it('lanza InternalServerErrorException si el rol solicitado no existe', async () => {
    const { servicio, cuentas } = crearServicioConMocks();
    cuentas.buscarRolPorNombre.mockResolvedValue(null);

    await expect(
      servicio.generarCredencialesPersona({
        personaId: 'per-1',
        correoAcceso: 'maria.garcia@colegio.edu.pe',
        rolNombre: Rol.DOCENTE,
      }),
    ).rejects.toThrow(InternalServerErrorException);
    expect(cuentas.crearCuentaTemporal).not.toHaveBeenCalled();
  });
});

describe('AutenticacionService: generarCredencialesApoderado', () => {
  const DTO = { personaId: 'per-1', correoAcceso: 'maria.garcia@colegio.edu.pe' };

  it('con un apoderado registrado genera la cuenta con el rol Apoderado', async () => {
    const { servicio, cuentas } = crearServicioConMocks();
    cuentas.personaEsApoderado.mockResolvedValue(true);
    cuentas.buscarRolPorNombre.mockResolvedValue({ id: 'rol-apo-1' });

    const resultado = await servicio.generarCredencialesApoderado(DTO);

    expect(cuentas.buscarRolPorNombre).toHaveBeenCalledWith(Rol.APODERADO);
    expect(cuentas.crearCuentaTemporal).toHaveBeenCalledWith(
      expect.objectContaining({ personaId: 'per-1', rolId: 'rol-apo-1' }),
    );
    expect(resultado.cuentaUsuarioId).toBe('cta-1');
  });

  it('lanza NotFoundException si la persona no existe', async () => {
    const { servicio, cuentas } = crearServicioConMocks();
    cuentas.buscarPersona.mockResolvedValue(null);

    await expect(servicio.generarCredencialesApoderado(DTO)).rejects.toThrow(NotFoundException);
  });

  it('lanza BadRequestException si la persona no está registrada como apoderado', async () => {
    const { servicio, cuentas } = crearServicioConMocks();
    cuentas.personaEsApoderado.mockResolvedValue(false);

    await expect(servicio.generarCredencialesApoderado(DTO)).rejects.toThrow(BadRequestException);
    expect(cuentas.crearCuentaTemporal).not.toHaveBeenCalled();
  });
});
