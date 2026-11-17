/**
 * @description Pruebas de las reglas puras del estado que se muestra de cada persona: el servidor lo calcula
 * y las pantallas solo lo pintan.
 */
import { estado_cuenta } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  EstadoPersona,
  estadoDeCuenta,
  estadoDeDocente,
  estadoDeEstudiante,
} from '../estado-persona.js';

describe('estadoDeCuenta', () => {
  it('sin cuenta (o sin el dato) no hay estado', () => {
    expect(estadoDeCuenta(null)).toBeNull();
    expect(estadoDeCuenta(undefined)).toBeNull();
  });

  it.each([
    [estado_cuenta.ACTIVA, EstadoPersona.ACTIVO],
    [estado_cuenta.PENDIENTE, EstadoPersona.PENDIENTE],
    [estado_cuenta.BLOQUEADA, EstadoPersona.BLOQUEADO],
  ])('la cuenta %s se muestra %s', (cuenta, esperado) => {
    expect(estadoDeCuenta(cuenta)).toBe(esperado);
  });
});

describe('estadoDeDocente', () => {
  it.each([
    [true, estado_cuenta.ACTIVA, EstadoPersona.ACTIVO],
    [false, estado_cuenta.ACTIVA, EstadoPersona.INACTIVO],
    [true, estado_cuenta.PENDIENTE, EstadoPersona.PENDIENTE],
    [false, estado_cuenta.PENDIENTE, EstadoPersona.INACTIVO],
    [true, estado_cuenta.BLOQUEADA, EstadoPersona.BLOQUEADO],
    // Una cuenta bloqueada manda sobre un perfil inactivo
    [false, estado_cuenta.BLOQUEADA, EstadoPersona.BLOQUEADO],
    [true, null, EstadoPersona.ACTIVO],
    [false, null, EstadoPersona.INACTIVO],
    [true, undefined, EstadoPersona.ACTIVO],
  ])('perfil activo=%s con cuenta %s se muestra %s', (activo, cuenta, esperado) => {
    expect(estadoDeDocente(activo, cuenta)).toBe(esperado);
  });
});

describe('estadoDeEstudiante', () => {
  it('con matrícula vigente en el año activo está activo; sin ella, inactivo', () => {
    expect(estadoDeEstudiante(true)).toBe(EstadoPersona.ACTIVO);
    expect(estadoDeEstudiante(false)).toBe(EstadoPersona.INACTIVO);
  });

  it('sin año escolar activo no hay estado que mostrar', () => {
    expect(estadoDeEstudiante(null)).toBeNull();
  });
});
