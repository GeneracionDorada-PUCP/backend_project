import { describe, expect, it } from 'vitest';
import { ValidadorCoberturaHojasPrisma } from '../../finalizacion-asignacion-periodo/infraestructura/validador-cobertura-hojas.prisma.js';
import { competenciasDe, competenciasEfectivas } from './competencias-entregable.js';
import { resolverLinaje } from './linaje-entregable.js';

const C1 = { id: 'c1', nombre: 'Indaga' };
const C2 = { id: 'c2', nombre: 'Explica' };

function nodo(
  id: string,
  padre: string | null,
  competencias: { id: string; nombre: string }[] = [],
) {
  return {
    id,
    titulo: id,
    estado: 'HABILITADO' as const,
    entregable_padre_id: padre,
    competencia_id: competencias[0]?.id ?? null,
    competencia: competencias[0] ?? null,
    entregable_competencia: competencias.slice(1).map((competencia) => ({ competencia })),
  };
}
const indice = <T extends { id: string }>(nodos: T[]) => new Map(nodos.map((n) => [n.id, n]));

describe('competencias de un entregable', () => {
  it('une la principal con las adicionales sin repetirlas', () => {
    expect(
      competenciasDe({
        competencia_id: 'c1',
        competencia: C1,
        entregable_competencia: [{ competencia: C1 }, { competencia: C2 }, { competencia: C2 }],
      }),
    ).toEqual([C1, C2]);
  });

  it('un registro anterior, con una sola competencia, se conserva igual', () => {
    expect(competenciasDe({ competencia_id: 'c1', competencia: C1 })).toEqual([C1]);
    expect(competenciasDe({ competencia_id: null, competencia: null })).toEqual([]);
  });

  it('hereda todas las del ancestro más cercano solo si no tiene propias', () => {
    const tipo = nodo('practicas', null, [C1, C2]);
    const heredera = nodo('practica-1', 'practicas');
    const propia = nodo('practica-2', 'practicas', [C2]);
    const porId = indice([tipo, heredera, propia]);

    expect(competenciasEfectivas(heredera, porId)).toEqual([C1, C2]);
    expect(competenciasEfectivas(propia, porId)).toEqual([C2]);
    expect(resolverLinaje(heredera, porId)).toMatchObject({
      competencia: C1,
      competenciaPropia: false,
    });
    expect(resolverLinaje(propia, porId).competenciaPropia).toBe(true);
  });

  it('una hoja con dos competencias cubre ambas al finalizar el curso', async () => {
    const nodos = [nodo('practicas', null), nodo('practica-1', 'practicas', [C1, C2])];
    const tx = { entregable: { findMany: async () => nodos } };

    const cobertura = await new ValidadorCoberturaHojasPrisma().validarCobertura(
      tx as never,
      'curso',
      'periodo',
      [C1, C2],
    );

    expect(cobertura.competenciasSinHojas).toEqual([]);
    expect(cobertura.hojas.map(({ id, competenciaId }) => [id, competenciaId])).toEqual([
      ['practica-1', 'c1'],
      ['practica-1', 'c2'],
    ]);
  });
});
