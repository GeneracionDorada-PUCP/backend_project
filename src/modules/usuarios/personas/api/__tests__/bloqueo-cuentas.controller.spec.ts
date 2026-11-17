/* oxlint-disable typescript/unbound-method -- se lee la metadata de los métodos del controlador, no se los invoca. */
import 'reflect-metadata';
import { ParseUUIDPipe } from '@nestjs/common';
import { GUARDS_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it, vi } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import type { MetadatosAuditoria } from '../../../../auditoria/api/auditar.decorator.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import { BloqueoCuentasController } from '../bloqueo-cuentas.controller.js';

type Metodo = 'situacion' | 'bloquear' | 'desbloquear';
const METODOS: Metodo[] = ['situacion', 'bloquear', 'desbloquear'];

function metodoDe(nombre: Metodo): object {
  return Object.getOwnPropertyDescriptor(BloqueoCuentasController.prototype, nombre)!
    .value as object;
}

describe('BloqueoCuentasController (metadatos)', () => {
  it('CA-55: exige sesión y deja pasar solo al rol Administrador en los tres métodos', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, BloqueoCuentasController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    for (const nombre of METODOS) {
      expect(Reflect.getMetadata(ROLES_KEY, metodoDe(nombre))).toEqual([Rol.ADMINISTRADOR]);
    }
  });

  it('CA-56: audita bloquear y desbloquear con sus propias acciones y no la consulta', () => {
    const bloquear: MetadatosAuditoria | undefined = Reflect.getMetadata(
      AUDITAR_KEY,
      metodoDe('bloquear'),
    );
    const desbloquear: MetadatosAuditoria | undefined = Reflect.getMetadata(
      AUDITAR_KEY,
      metodoDe('desbloquear'),
    );

    expect(bloquear).toMatchObject({ accion: 'BLOQUEAR_USUARIO', entidad: 'persona' });
    expect(desbloquear).toMatchObject({ accion: 'DESBLOQUEAR_USUARIO', entidad: 'persona' });
    expect(Reflect.getMetadata(AUDITAR_KEY, metodoDe('situacion'))).toBeUndefined();
  });

  it.each(METODOS)('%s valida que personaId sea un UUID', (nombre) => {
    const argumentos: Record<string, { data: string; pipes: unknown[] }> = Reflect.getMetadata(
      ROUTE_ARGS_METADATA,
      BloqueoCuentasController,
      nombre,
    );

    const personaId = Object.values(argumentos).find((a) => a.data === 'personaId');
    expect(personaId?.pipes).toContain(ParseUUIDPipe);
  });
});

describe('BloqueoCuentasController', () => {
  it('CA-55: pasa al servicio la persona de la ruta y la cuenta de la sesión, nunca otra', async () => {
    const servicio = {
      situacion: vi.fn().mockResolvedValue({ accion: 'BLOQUEAR' }),
      bloquear: vi.fn().mockResolvedValue({ estadoCuenta: 'BLOQUEADA', advertencias: [] }),
      desbloquear: vi.fn().mockResolvedValue({ estadoCuenta: 'ACTIVA' }),
    };
    const controlador = new BloqueoCuentasController(servicio as never);

    await controlador.situacion('p-1', 'cuenta-admin');
    await controlador.bloquear('p-1', 'cuenta-admin');
    await controlador.desbloquear('p-1', 'cuenta-admin');

    expect(servicio.situacion).toHaveBeenCalledWith('p-1', 'cuenta-admin');
    expect(servicio.bloquear).toHaveBeenCalledWith('p-1', 'cuenta-admin');
    expect(servicio.desbloquear).toHaveBeenCalledWith('p-1', 'cuenta-admin');
  });
});
