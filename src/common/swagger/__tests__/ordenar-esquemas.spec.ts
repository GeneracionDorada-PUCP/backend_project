import { describe, expect, it } from 'vitest';
import { ordenarEsquemas, recursoDelEsquema } from '../ordenar-esquemas.js';

function nombresOrdenados(nombres: string[]): string[] {
  const esquemas = Object.fromEntries(nombres.map((nombre) => [nombre, { type: 'object' }]));
  return Object.keys(ordenarEsquemas(esquemas));
}

describe('recursoDelEsquema', () => {
  it.each([
    ['GradoEntity', 'Grado'],
    ['CreateGradoDto', 'Grado'],
    ['UpdateGradoDto', 'Grado'],
    ['ColocarClaseDto', 'Clase'],
    ['VistaHorarioRespuesta', 'VistaHorario'],
    ['SeccionGradoAnioEntity', 'SeccionGradoAnio'],
    ['LoginDto', 'Login'],
    ['DiaSemana', 'DiaSemana'],
  ])('%s pertenece al recurso %s', (esquema, recurso) => {
    expect(recursoDelEsquema(esquema)).toBe(recurso);
  });

  it('no deja el recurso vacío cuando el nombre es solo un prefijo o un sufijo', () => {
    expect(recursoDelEsquema('Create')).toBe('Create');
    expect(recursoDelEsquema('Dto')).toBe('Dto');
  });
});

describe('ordenarEsquemas', () => {
  it('agrupa los esquemas de un mismo recurso, con el modelo antes que sus DTOs', () => {
    expect(
      nombresOrdenados(['UpdateGradoDto', 'CreateInstitucionDto', 'GradoEntity', 'CreateGradoDto']),
    ).toEqual(['GradoEntity', 'CreateGradoDto', 'UpdateGradoDto', 'CreateInstitucionDto']);
  });

  it('ordena los recursos alfabéticamente', () => {
    expect(nombresOrdenados(['ZonaEntity', 'AulaEntity', 'MesaEntity'])).toEqual([
      'AulaEntity',
      'MesaEntity',
      'ZonaEntity',
    ]);
  });

  it('deja al final los esquemas que no son modelos ni DTOs', () => {
    expect(
      nombresOrdenados(['DiaSemana', 'GradoEntity', 'EstadoHorario', 'CreateGradoDto']),
    ).toEqual(['GradoEntity', 'CreateGradoDto', 'DiaSemana', 'EstadoHorario']);
  });

  it('conserva todos los esquemas y su contenido', () => {
    const entrada = { BEntity: { a: 1 }, AEntity: { a: 2 }, CEnum: { a: 3 } };

    const salida = ordenarEsquemas(entrada);

    expect(Object.keys(salida)).toHaveLength(3);
    expect(salida.AEntity).toEqual({ a: 2 });
    expect(salida.CEnum).toEqual({ a: 3 });
  });

  it('da el mismo resultado sin importar el orden de entrada', () => {
    const nombres = ['UpdateXDto', 'XEntity', 'CreateXDto', 'YEntity', 'Estado'];

    expect(nombresOrdenados(nombres)).toEqual(nombresOrdenados([...nombres].reverse()));
  });
});
