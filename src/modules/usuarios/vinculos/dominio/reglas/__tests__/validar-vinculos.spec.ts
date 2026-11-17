import { describe, expect, it } from 'vitest';
import type {
  ApoderadoNuevo,
  EstudianteNuevo,
  VinculoConApoderado,
  VinculoConEstudiante,
} from '../../tipos/vinculos.types.js';
import {
  problemaEnVinculosConApoderados,
  problemaEnVinculosConEstudiantes,
} from '../validar-vinculos.js';

function apoderadoNuevo(dni: string, correo: string): ApoderadoNuevo {
  return {
    nombres: 'Luis',
    apellidoPaterno: 'Torres',
    dni,
    fechaNacimiento: new Date('1980-01-01'),
    correoAcceso: correo,
  };
}

function estudianteNuevo(dni: string): EstudianteNuevo {
  return {
    nombres: 'Ana',
    apellidoPaterno: 'Pérez',
    dni,
    fechaNacimiento: new Date('2012-01-01'),
    genero: 'Femenino',
  };
}

const existente = (id: string, esPrincipal = false): VinculoConApoderado => ({
  apoderadoId: id,
  parentesco: 'MADRE',
  esPrincipal,
});

describe('problemaEnVinculosConApoderados', () => {
  it('CA-25: sin apoderados es un problema', () => {
    expect(problemaEnVinculosConApoderados([])).toBe('Debe indicar al menos un apoderado');
  });

  it('CA-27: exige exactamente un apoderado principal', () => {
    expect(problemaEnVinculosConApoderados([existente('a'), existente('b')])).toBe(
      'Debe haber exactamente un apoderado principal',
    );
    expect(problemaEnVinculosConApoderados([existente('a', true), existente('b', true)])).toBe(
      'Debe haber exactamente un apoderado principal',
    );
    expect(problemaEnVinculosConApoderados([existente('a', true), existente('b')])).toBeNull();
  });

  it('CA-25: cada apoderado es existente o nuevo, no ambos ni ninguno', () => {
    const ambos: VinculoConApoderado = {
      apoderadoId: 'a',
      nuevo: apoderadoNuevo('11111111', 'a@x.pe'),
      parentesco: 'PADRE',
      esPrincipal: true,
    };
    const ninguno: VinculoConApoderado = { parentesco: 'PADRE', esPrincipal: true };

    const mensaje = 'Cada apoderado debe ser uno existente o uno nuevo';
    expect(problemaEnVinculosConApoderados([ambos])).toBe(mensaje);
    expect(problemaEnVinculosConApoderados([ninguno])).toBe(mensaje);
  });

  it('CA-25: no repite al mismo apoderado existente', () => {
    expect(problemaEnVinculosConApoderados([existente('a', true), existente('a')])).toBe(
      'Un apoderado no puede repetirse',
    );
  });

  it('CA-26: dos apoderados nuevos no comparten DNI ni correo de acceso', () => {
    const base = { parentesco: 'PADRE', esPrincipal: false } as const;
    const mismoDni: VinculoConApoderado[] = [
      { ...base, esPrincipal: true, nuevo: apoderadoNuevo('11111111', 'a@x.pe') },
      { ...base, nuevo: apoderadoNuevo('11111111', 'b@x.pe') },
    ];
    const mismoCorreo: VinculoConApoderado[] = [
      { ...base, esPrincipal: true, nuevo: apoderadoNuevo('11111111', 'a@x.pe') },
      { ...base, nuevo: apoderadoNuevo('22222222', 'A@X.pe') },
    ];

    expect(problemaEnVinculosConApoderados(mismoDni)).toBe(
      'Dos personas nuevas no pueden tener el mismo DNI',
    );
    expect(problemaEnVinculosConApoderados(mismoCorreo)).toBe(
      'Dos apoderados nuevos no pueden tener el mismo correo de acceso',
    );
  });
});

describe('problemaEnVinculosConEstudiantes', () => {
  const existenteE = (id: string): VinculoConEstudiante => ({
    estudianteId: id,
    parentesco: 'PADRE',
    esPrincipal: false,
  });

  it('CA-28: sin estudiantes no hay problema (es opcional)', () => {
    expect(problemaEnVinculosConEstudiantes([])).toBeNull();
  });

  it('CA-29: cada estudiante es existente o nuevo, sin repetir existentes', () => {
    const ambos: VinculoConEstudiante = {
      estudianteId: 'e',
      nuevo: estudianteNuevo('33333333'),
      parentesco: 'PADRE',
      esPrincipal: true,
    };

    expect(problemaEnVinculosConEstudiantes([ambos])).toBe(
      'Cada estudiante debe ser uno existente o uno nuevo',
    );
    expect(problemaEnVinculosConEstudiantes([existenteE('e'), existenteE('e')])).toBe(
      'Un estudiante no puede repetirse',
    );
  });

  it('CA-29: dos estudiantes nuevos no comparten DNI', () => {
    const nuevo = (dni: string): VinculoConEstudiante => ({
      nuevo: estudianteNuevo(dni),
      parentesco: 'PADRE',
      esPrincipal: true,
    });

    expect(problemaEnVinculosConEstudiantes([nuevo('33333333'), nuevo('33333333')])).toBe(
      'Dos personas nuevas no pueden tener el mismo DNI',
    );
    expect(problemaEnVinculosConEstudiantes([nuevo('33333333'), nuevo('44444444')])).toBeNull();
  });
});
