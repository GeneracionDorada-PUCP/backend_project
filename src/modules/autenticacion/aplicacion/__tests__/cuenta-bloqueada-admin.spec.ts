/**
 * @description Pruebas del inicio de sesión de una cuenta bloqueada por la administración (TR-H18): el
 * mensaje de bloqueo solo se muestra con la contraseña correcta, para no revelar a quien no la conoce
 * que la cuenta existe y está bloqueada, y el intento no suma al contador de contraseñas incorrectas.
 */
import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { estado_cuenta } from '@prisma/client';
import bcrypt from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../common/constants/roles.constants.js';
import type { MailService } from '../../../../common/mail/mail.service.js';
import type { AuditoriaService } from '../../../auditoria/aplicacion/auditoria.service.js';
import {
  CODIGO_CUENTA_BLOQUEADA,
  MENSAJE_CUENTA_BLOQUEADA,
} from '../../autenticacion.constants.js';
import { AutenticacionService } from '../autenticacion.service.js';
import { RevocacionTokens } from '../revocacion-tokens.js';
import { comoPuerto, crearCuentasSimuladas } from './cuentas-simuladas.js';

const CLAVE = 'ClaveCorrecta2026!';
const CORREO = 'usuario@colegio.edu.pe';

function crearEntorno(estado: estado_cuenta) {
  const cuentas = crearCuentasSimuladas({
    id: 'cta-1',
    persona_id: 'per-1',
    correo_acceso: CORREO,
    contrasena_hash: bcrypt.hashSync(CLAVE, 4),
    estado,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    persona: { nombres: 'Carlos', apellido_paterno: 'García', apellido_materno: null },
    cuenta_rol: [{ rol: { id: 'rol-1', nombre: Rol.DOCENTE } }],
  });
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const servicio = new AutenticacionService(
    { sign: vi.fn().mockReturnValue('token') } as unknown as JwtService,
    {} as unknown as MailService,
    auditoria as unknown as AuditoriaService,
    new RevocacionTokens(),
    comoPuerto(cuentas),
  );
  return { servicio, cuentas, auditoria };
}

/** Intenta iniciar sesión y devuelve la excepción lanzada. */
async function rechazo(
  servicio: AutenticacionService,
  clave: string,
): Promise<UnauthorizedException> {
  const error: unknown = await servicio.login(CORREO, clave).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(UnauthorizedException);
  return error as UnauthorizedException;
}

describe('inicio de sesión de una cuenta bloqueada por la administración', () => {
  it('CA-42: con la contraseña correcta responde el mensaje de bloqueo con su código', async () => {
    const { servicio, cuentas } = crearEntorno(estado_cuenta.BLOQUEADA);

    const error = await rechazo(servicio, CLAVE);

    expect(error.getResponse()).toEqual({
      message: MENSAJE_CUENTA_BLOQUEADA,
      codigo: CODIGO_CUENTA_BLOQUEADA,
    });
    expect(MENSAJE_CUENTA_BLOQUEADA).toBe(
      'Su cuenta está bloqueada. Comuníquese con la administración.',
    );
    expect(cuentas.registrarAccesoCorrecto).not.toHaveBeenCalled();
  });

  it('CA-42: deja constancia del rechazo en la bitácora con su motivo', async () => {
    const { servicio, auditoria } = crearEntorno(estado_cuenta.BLOQUEADA);

    await rechazo(servicio, CLAVE);

    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        accion: 'INICIAR_SESION',
        datosDespues: { correo: CORREO, motivo: 'CUENTA_BLOQUEADA_POR_ADMINISTRACION' },
      }),
    );
  });

  it('CA-43: con una contraseña incorrecta responde el mensaje genérico, sin revelar el bloqueo ni sumar intentos', async () => {
    const { servicio, cuentas } = crearEntorno(estado_cuenta.BLOQUEADA);

    const error = await rechazo(servicio, 'ClaveEquivocada1!');

    expect(error.message).toBe('Credenciales incorrectas');
    expect(error.getResponse()).not.toHaveProperty('codigo');
    expect(cuentas.guardarIntentosFallidos).not.toHaveBeenCalled();
  });

});
