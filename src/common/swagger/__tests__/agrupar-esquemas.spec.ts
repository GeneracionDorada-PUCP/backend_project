import type { OpenAPIObject } from '@nestjs/swagger';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { agruparEsquemasPorEtiqueta, ordenarEsquemasPorGrupos } from '../agrupar-esquemas.js';
import { crearScriptAgrupacion } from '../crear-script-agrupacion.js';

const ref = (nombre: string) => ({ $ref: `#/components/schemas/${nombre}` });
const respuesta = (nombre: string) => ({
  responses: { '200': { content: { 'application/json': { schema: ref(nombre) } } } },
});

/** Documento mínimo: dos recursos y un enum anidado en uno de ellos. */
function crearDocumento(): OpenAPIObject {
  return {
    openapi: '3.0.0',
    info: { title: 'prueba', version: '1' },
    paths: {
      '/grados': {
        get: { tags: ['grados'], ...respuesta('GradoEntity') },
        post: {
          tags: ['grados'],
          requestBody: { content: { 'application/json': { schema: ref('CreateGradoDto') } } },
          ...respuesta('GradoEntity'),
        },
      },
      '/secciones': {
        get: { tags: ['secciones'], ...respuesta('SeccionEntity') },
      },
    },
    components: {
      schemas: {
        SeccionEntity: { properties: { grado: ref('GradoEntity'), estado: ref('Estado') } },
        GradoEntity: { type: 'object' },
        CreateGradoDto: { type: 'object' },
        Estado: { type: 'string' },
        Huerfano: { type: 'object' },
      },
    },
  } as unknown as OpenAPIObject;
}

describe('agruparEsquemasPorEtiqueta', () => {
  it('agrupa cada esquema bajo la etiqueta de los endpoints que lo usan', () => {
    const grupos = agruparEsquemasPorEtiqueta(crearDocumento());

    expect(grupos.find((g) => g.nombre === 'grados')?.esquemas).toEqual([
      'GradoEntity',
      'CreateGradoDto',
    ]);
    expect(grupos.find((g) => g.nombre === 'secciones')?.esquemas).toEqual([
      'SeccionEntity',
      'Estado',
    ]);
  });

  it('asigna un esquema compartido a la etiqueta que lo usa directamente', () => {
    const grupos = agruparEsquemasPorEtiqueta(crearDocumento());

    const dondeEsta = grupos.find((g) => g.esquemas.includes('GradoEntity'));
    expect(dondeEsta?.nombre).toBe('grados');
  });

  it('deja los esquemas que ningún endpoint usa en un grupo final llamado Otros', () => {
    const grupos = agruparEsquemasPorEtiqueta(crearDocumento());

    expect(grupos[grupos.length - 1]).toEqual({ nombre: 'Otros', esquemas: ['Huerfano'] });
  });

  it('ordena los grupos alfabéticamente por etiqueta', () => {
    const nombres = agruparEsquemasPorEtiqueta(crearDocumento()).map((g) => g.nombre);

    expect(nombres).toEqual(['grados', 'secciones', 'Otros']);
  });

  it('no pierde ni repite esquemas', () => {
    const documento = crearDocumento();
    const todos = agruparEsquemasPorEtiqueta(documento).flatMap((g) => g.esquemas);

    expect([...todos].sort()).toEqual(Object.keys(documento.components?.schemas ?? {}).sort());
  });
});

describe('ordenarEsquemasPorGrupos', () => {
  it('devuelve los esquemas con cada grupo contiguo y su contenido intacto', () => {
    const documento = crearDocumento();
    const grupos = agruparEsquemasPorEtiqueta(documento);

    const ordenados = ordenarEsquemasPorGrupos(documento.components?.schemas ?? {}, grupos);

    expect(Object.keys(ordenados)).toEqual(grupos.flatMap((g) => g.esquemas));
    expect(ordenados.Estado).toEqual({ type: 'string' });
  });
});

describe('crearScriptAgrupacion', () => {
  const grupos = [{ nombre: 'grados', esquemas: ['GradoEntity'] }];

  it('genera JavaScript válido', () => {
    expect(() => new Script(crearScriptAgrupacion(grupos))).not.toThrow();
  });

  it('incluye los grupos y no deja un cierre de etiqueta que rompa la página', () => {
    const script = crearScriptAgrupacion([{ nombre: '</script>', esquemas: ['X'] }]);

    expect(script).toContain('"nombre":"\\u003c/script>"');
    expect(script).not.toContain('</script>');
  });
});
