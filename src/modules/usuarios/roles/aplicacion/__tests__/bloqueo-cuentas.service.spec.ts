/**
 * @description Pruebas del caso de uso de bloqueo de cuentas: la vista de situación y la traducción de los
 * rechazos de la regla a las respuestas HTTP (409 y 422 con código y motivo).
 */
import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { estado_cuenta } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  CODIGO_BLOQUEO_RECHAZADO,
  MotivoBloqueo,
  type SituacionCuenta,
} from '../../dominio/tipos/bloqueo.types.js';
import { CodigoAdvertencia } from '../../dominio/tipos/roles.types.js';
import { BloqueoCuentasService } from '../bloqueo-cuentas.service.js';

function situacion(cambios: Partial<SituacionCuenta> = {}): SituacionCuenta {
  return {
    personaId: 'persona-1',
    nombre: 'Ana Pérez',
    cuentaId: 'cuenta-1',
    estado: estado_cuenta.ACTIVA,
    contrasenaCambiadaEn: new Date('2026-11-01T10:00:00Z'),
    ultimoAcceso: null,
    esLaPropiaCuenta: false,
    esAdministrador: false,
    esDirector: false,
    administradoresActivosOtros: 1,
    directoresActivosOtros: 1,
    ...cambios,
  };
}

function crearServicio(
  lectura: SituacionCuenta | null = situacion(),
  aplicacion: unknown = {
    aplicado: true,
    estado: estado_cuenta.BLOQUEADA,
    advertencias: [],
  },
) {
  const repositorio = {
    situacionDe: vi.fn().mockResolvedValue(lectura),
    aplicar: vi.fn().mockResolvedValue(aplicacion),
  };
  return { servicio: new BloqueoCuentasService(repositorio as never), repositorio };
}

describe('BloqueoCuentasService.situacion', () => {
  it('CA-58: una cuenta activa ofrece BLOQUEAR y está permitido', async () => {
    const { servicio, repositorio } = crearServicio();

    const vista = await servicio.situacion('persona-1', 'cuenta-9');

    expect(vista).toEqual({
      tieneCuenta: true,
      estadoCuenta: estado_cuenta.ACTIVA,
      accion: 'BLOQUEAR',
      permitido: true,
      motivo: null,
      avisaSinDirector: false,
    });
    expect(repositorio.situacionDe).toHaveBeenCalledWith('persona-1', 'cuenta-9');
  });

  it('CA-58: una cuenta bloqueada ofrece DESBLOQUEAR', async () => {
    const { servicio } = crearServicio(situacion({ estado: estado_cuenta.BLOQUEADA }));

    const vista = await servicio.situacion('persona-1', 'cuenta-9');

    expect(vista).toMatchObject({ accion: 'DESBLOQUEAR', permitido: true, motivo: null });
  });

  it('CA-67: la propia cuenta no está permitida y trae su motivo', async () => {
    const { servicio } = crearServicio(situacion({ esLaPropiaCuenta: true }));

    const vista = await servicio.situacion('persona-1', 'cuenta-1');

    expect(vista).toMatchObject({
      accion: 'BLOQUEAR',
      permitido: false,
      motivo: MotivoBloqueo.CUENTA_PROPIA,
    });
  });

  it('CA-67: el único administrador activo no está permitido', async () => {
    const { servicio } = crearServicio(
      situacion({ esAdministrador: true, administradoresActivosOtros: 0 }),
    );

    const vista = await servicio.situacion('persona-1', 'cuenta-9');

    expect(vista).toMatchObject({ permitido: false, motivo: MotivoBloqueo.ULTIMO_ADMINISTRADOR });
  });

  it('CA-65: avisa SIN_DIRECTOR solo cuando es el único Director', async () => {
    const { servicio } = crearServicio(situacion({ esDirector: true, directoresActivosOtros: 0 }));

    const vista = await servicio.situacion('persona-1', 'cuenta-9');

    expect(vista).toMatchObject({ permitido: true, avisaSinDirector: true });
  });

  it('CA-63: sin cuenta no hay acción y el motivo es SIN_CUENTA', async () => {
    const { servicio } = crearServicio(situacion({ cuentaId: null, estado: null }));

    const vista = await servicio.situacion('persona-1', 'cuenta-9');

    expect(vista).toEqual({
      tieneCuenta: false,
      estadoCuenta: null,
      accion: null,
      permitido: false,
      motivo: MotivoBloqueo.SIN_CUENTA,
      avisaSinDirector: false,
    });
  });

  it('lanza 404 si la persona no existe', async () => {
    const { servicio } = crearServicio(null);

    await expect(servicio.situacion('persona-1', 'cuenta-9')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('BloqueoCuentasService.bloquear y desbloquear', () => {
  it('CA-39: bloquear delega al repositorio y devuelve el estado y los avisos', async () => {
    const { servicio, repositorio } = crearServicio(undefined, {
      aplicado: true,
      estado: estado_cuenta.BLOQUEADA,
      advertencias: [CodigoAdvertencia.SIN_DIRECTOR],
    });

    const resultado = await servicio.bloquear('persona-1', 'cuenta-9');

    expect(resultado).toEqual({
      estadoCuenta: estado_cuenta.BLOQUEADA,
      advertencias: [CodigoAdvertencia.SIN_DIRECTOR],
    });
    expect(repositorio.aplicar).toHaveBeenCalledWith('persona-1', 'cuenta-9', 'BLOQUEAR');
  });

  it('CA-46: desbloquear devuelve el estado al que volvió la cuenta', async () => {
    const { servicio, repositorio } = crearServicio(undefined, {
      aplicado: true,
      estado: estado_cuenta.ACTIVA,
      advertencias: [],
    });

    const resultado = await servicio.desbloquear('persona-1', 'cuenta-9');

    expect(resultado).toEqual({ estadoCuenta: estado_cuenta.ACTIVA });
    expect(repositorio.aplicar).toHaveBeenCalledWith('persona-1', 'cuenta-9', 'DESBLOQUEAR');
  });

  it.each([MotivoBloqueo.CUENTA_PROPIA, MotivoBloqueo.ULTIMO_ADMINISTRADOR])(
    'CA-49 y CA-50: %s se rechaza con 422, el código del bloqueo y el motivo en el detalle',
    async (motivo) => {
      const { servicio } = crearServicio(undefined, { aplicado: false, motivo });

      const error: unknown = await servicio
        .bloquear('persona-1', 'cuenta-9')
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
        codigo: CODIGO_BLOQUEO_RECHAZADO,
        detalle: { motivo },
      });
    },
  );

  it.each([
    MotivoBloqueo.SIN_CUENTA,
    MotivoBloqueo.YA_BLOQUEADA,
    MotivoBloqueo.NO_BLOQUEADA,
  ])('CA-53 y CA-54: %s se rechaza con 409', async (motivo) => {
    const { servicio } = crearServicio(undefined, { aplicado: false, motivo });

    await expect(servicio.desbloquear('persona-1', 'cuenta-9')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('lanza 404 si la persona no existe', async () => {
    const { servicio } = crearServicio(undefined, null);

    await expect(servicio.bloquear('persona-1', 'cuenta-9')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
