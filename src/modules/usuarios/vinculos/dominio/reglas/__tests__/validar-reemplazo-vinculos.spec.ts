import { describe, expect, it } from 'vitest';
import type {
  ApoderadoDelEstudiante,
  EstudianteDelApoderado,
  VinculoConEstudiante,
} from '../../tipos/vinculos.types.js';
import {
  problemaAlQuitarApoderados,
  problemaEnReemplazoDeEstudiantes,
} from '../validar-reemplazo-vinculos.js';

function apoderado(id: string, cantidadEstudiantes: number): ApoderadoDelEstudiante {
  return {
    apoderadoId: id,
    personaId: `per-${id}`,
    nombreCompleto: `Apoderado ${id}`,
    dni: '40000000',
    parentesco: 'MADRE',
    esPrincipal: false,
    cantidadEstudiantes,
  };
}

function estudiante(
  id: string,
  sobrescribir: Partial<EstudianteDelApoderado> = {},
): EstudianteDelApoderado {
  return {
    estudianteId: id,
    nombreCompleto: `Estudiante ${id}`,
    dni: '71234567',
    gradoActual: null,
    parentesco: 'MADRE',
    esPrincipal: false,
    otrosApoderados: 1,
    apoderadoPrincipal: null,
    ...sobrescribir,
  };
}

const conservar = (
  id: string,
  esPrincipal = false,
  parentesco: VinculoConEstudiante['parentesco'] = 'MADRE',
): VinculoConEstudiante => ({ estudianteId: id, parentesco, esPrincipal });

describe('problemaAlQuitarApoderados (estudiante)', () => {
  it('V3: quitar a un apoderado que tiene otros estudiantes está permitido', () => {
    const actuales = [apoderado('a', 3), apoderado('b', 1)];

    expect(problemaAlQuitarApoderados(actuales, ['b'])).toBeNull();
  });

  it('V3: quitar a un apoderado cuyo único estudiante es este lo dejaría sin estudiantes: se rechaza con su nombre', () => {
    const actuales = [apoderado('a', 1), apoderado('b', 2)];

    expect(problemaAlQuitarApoderados(actuales, ['b'])).toBe(
      'Quitar a Apoderado a lo dejaría sin estudiantes a cargo: un apoderado con estudiantes debe conservar al menos uno.',
    );
  });

  it('V3: sin quitar a nadie no hay problema', () => {
    expect(problemaAlQuitarApoderados([apoderado('a', 1)], ['a'])).toBeNull();
  });
});

describe('problemaEnReemplazoDeEstudiantes (apoderado)', () => {
  it('V3: no puede quedarse sin ningún estudiante si ya tenía', () => {
    expect(problemaEnReemplazoDeEstudiantes([estudiante('e1')], [])).toBe(
      'Un apoderado con estudiantes a cargo debe conservar al menos uno.',
    );
  });

  it('V5: un apoderado sin estudiantes puede seguir sin ellos', () => {
    expect(problemaEnReemplazoDeEstudiantes([], [])).toBeNull();
  });

  it('V4: no se quita a un estudiante donde es el principal y hay otros apoderados', () => {
    const actuales = [
      estudiante('e1', { esPrincipal: true, otrosApoderados: 2 }),
      estudiante('e2'),
    ];

    expect(problemaEnReemplazoDeEstudiantes(actuales, [conservar('e2')])).toBe(
      'Es el apoderado principal de Estudiante e1 y tiene otros apoderados: cambie el principal desde la ficha del estudiante antes de quitarlo.',
    );
  });

  it('V3: no se quita a un estudiante del que es el único apoderado', () => {
    const actuales = [
      estudiante('e1', { esPrincipal: true, otrosApoderados: 0 }),
      estudiante('e2'),
    ];

    expect(problemaEnReemplazoDeEstudiantes(actuales, [conservar('e2')])).toBe(
      'Es el único apoderado de Estudiante e1: un estudiante debe tener al menos un apoderado.',
    );
  });

  it('V4: se puede quitar a un estudiante donde no es el principal', () => {
    const actuales = [estudiante('e1'), estudiante('e2', { esPrincipal: true })];

    expect(problemaEnReemplazoDeEstudiantes(actuales, [conservar('e2', true)])).toBeNull();
  });

  it('V4: no se deja de ser el principal de un estudiante que se conserva sin elegir otro desde su ficha', () => {
    const actuales = [estudiante('e1', { esPrincipal: true })];

    expect(problemaEnReemplazoDeEstudiantes(actuales, [conservar('e1', false)])).toBe(
      'Es el apoderado principal de Estudiante e1: elija otro principal desde la ficha del estudiante.',
    );
  });

  it('V2: conservar a un estudiante cambiando su parentesco o agregar uno nuevo está permitido', () => {
    const actuales = [estudiante('e1', { esPrincipal: true })];

    expect(
      problemaEnReemplazoDeEstudiantes(actuales, [conservar('e1', true, 'TUTOR_LEGAL')]),
    ).toBeNull();
    expect(
      problemaEnReemplazoDeEstudiantes(actuales, [
        conservar('e1', true),
        {
          nuevo: {
            nombres: 'Ana',
            apellidoPaterno: 'Pérez',
            dni: '71234568',
            fechaNacimiento: new Date('2012-03-01'),
            genero: 'Femenino',
          },
          parentesco: 'MADRE',
          esPrincipal: true,
        },
      ]),
    ).toBeNull();
  });
});
