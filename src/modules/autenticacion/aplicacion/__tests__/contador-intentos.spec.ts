/**
 * @description Pruebas del contador de contraseñas incorrectas del inicio de sesión: cuenta los intentos,
 * bloquea la cuenta al llegar al máximo y vuelve a contar desde uno cuando el bloqueo ya venció.
 */
import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import { MAX_INTENTOS_FALLIDOS, MINUTOS_BLOQUEO } from '../../autenticacion.constants.js';
import type { RepositorioCuentas } from '../../dominio/puertos/repositorio-cuentas.js';
import { AutenticacionService } from '../autenticacion.service.js';
import { RevocacionTokens } from '../revocacion-tokens.js';

const CLAVE = 'ClaveCorrecta2026!';
const CORREO = 'usuario@colegio.edu.pe';

function crearEntorno(cuenta: { intentos_fallidos: number; bloqueado_hasta: Date | null }) {
  const cuentaMock = {
    id: 'cta-1',
    persona_id: 'per-1',
    correo_acceso: CORREO,
    contrasena_hash: bcrypt.hashSync(CLAVE, 4),
    estado: estado_cuenta.ACTIVA as estado_cuenta,
    persona: { nombres: 'Carlos', apellido_paterno: 'García', apellido_materno: null },
    cuenta_rol: [{ rol: { id: 'rol-1', nombre: Rol.DOCENTE } }],
    ...cuenta,
  };
  const prisma = { cuenta_usuario: { findUnique: vi.fn().mockResolvedValue(cuentaMock) } };
  const guardarIntentosFallidos = vi.fn().mockResolvedValue(undefined);
  const servicio = new AutenticacionService(
    prisma as unknown as PrismaService,
    { sign: vi.fn().mockReturnValue('token') } as unknown as JwtService,
    {} as unknown as MailService,
    { registrar: vi.fn().mockResolvedValue(undefined) } as unknown as AuditoriaService,
    new RevocacionTokens(),
    { guardarIntentosFallidos } as unknown as RepositorioCuentas,
  );
  return { servicio, guardarIntentosFallidos };
}

describe('contador de contraseñas incorrectas del inicio de sesión', () => {
  it('con el bloqueo vencido, un error vuelve a contar desde 1 y limpia el bloqueo', async () => {
    const { servicio, guardarIntentosFallidos } = crearEntorno({
      intentos_fallidos: MAX_INTENTOS_FALLIDOS,
      bloqueado_hasta: new Date(Date.now() - 60_000),
    });

    await expect(servicio.login(CORREO, 'ClaveEquivocada1!')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(guardarIntentosFallidos).toHaveBeenCalledExactlyOnceWith('cta-1', 1, null);
  });

  it('sin bloqueo previo, el error que llega al máximo bloquea durante MINUTOS_BLOQUEO', async () => {
    const { servicio, guardarIntentosFallidos } = crearEntorno({
      intentos_fallidos: MAX_INTENTOS_FALLIDOS - 1,
      bloqueado_hasta: null,
    });
    const antes = Date.now();

    await expect(servicio.login(CORREO, 'ClaveEquivocada1!')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    const [cuentaId, intentos, bloqueadoHasta] = guardarIntentosFallidos.mock.calls[0] as [
      string,
      number,
      Date,
    ];
    expect([cuentaId, intentos]).toEqual(['cta-1', MAX_INTENTOS_FALLIDOS]);
    const esperado = antes + MINUTOS_BLOQUEO * 60_000;
    expect(Math.abs(bloqueadoHasta.getTime() - esperado)).toBeLessThan(5_000);
  });
});
