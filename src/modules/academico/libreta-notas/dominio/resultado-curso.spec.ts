import { Prisma, estado_entregable, tipo_registro } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  calcularCalificacionFinal,
  calcularResultadoBimestre,
  type NodoCursoLibreta,
} from './resultado-curso.js';

function hoja(id: string, extra: Partial<NodoCursoLibreta> = {}): NodoCursoLibreta {
  return {
    id,
    titulo: id,
    descripcion: null,
    estado: estado_entregable.HABILITADO,
    pesoComponente: 1,
    fechaLimite: null,
    padreId: null,
    esHoja: true,
    competencia: null,
    cobertura: 'NO_APLICA',
    calificada: true,
    nota: new Prisma.Decimal(10),
    nivel: null,
    ...extra,
  };
}

const cuantitativo = tipo_registro.CUANTITATIVO;

describe('calcularResultadoBimestre', () => {
  it('pondera las hojas con sus pesos', () => {
    const r = calcularResultadoBimestre(
      [
        hoja('a', { pesoComponente: 30, nota: new Prisma.Decimal(10) }),
        hoja('b', { pesoComponente: 70, nota: new Prisma.Decimal(20) }),
      ],
      cuantitativo,
      true,
    );
    expect(r).toMatchObject({ estado: 'CALIFICADO', resultado: '17.00', calificados: 2 });
  });

  it('respeta la jerarquía: cada unidad se pondera dentro de su padre', () => {
    const r = calcularResultadoBimestre(
      [
        hoja('u1', { esHoja: false, pesoComponente: 50, calificada: false, nota: null }),
        hoja('a', { padreId: 'u1', pesoComponente: 1, nota: new Prisma.Decimal(10) }),
        hoja('b', { padreId: 'u1', pesoComponente: 3, nota: new Prisma.Decimal(14) }),
        hoja('c', { pesoComponente: 50, nota: new Prisma.Decimal(20) }),
      ],
      cuantitativo,
      true,
    );
    expect(r.resultado).toBe('16.50');
    const unidad = r.unidades.find((item) => item.id === 'u1');
    expect(unidad).toMatchObject({ titulo: 'u1', resultado: '13.00' });
    expect(unidad?.hojas.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('anida correctamente subunidades dentro de unidades padre multinivel', () => {
    const r = calcularResultadoBimestre(
      [
        hoja('padre-raiz', { esHoja: false, pesoComponente: 100, calificada: false, nota: null }),
        hoja('hoja-directa', {
          padreId: 'padre-raiz',
          pesoComponente: 55,
          nota: new Prisma.Decimal(11),
        }),
        hoja('subunidad', {
          padreId: 'padre-raiz',
          esHoja: false,
          pesoComponente: 45,
          calificada: false,
          nota: null,
        }),
        hoja('nieto-1', { padreId: 'subunidad', pesoComponente: 1, nota: new Prisma.Decimal(11) }),
        hoja('nieto-2', { padreId: 'subunidad', pesoComponente: 1, nota: new Prisma.Decimal(20) }),
      ],
      cuantitativo,
      true,
    );
    expect(r.resultado).toBe('13.03');
    // En el primer nivel solo debe estar padre-raiz (no subunidad)
    expect(r.unidades).toHaveLength(1);
    const raiz = r.unidades[0];
    expect(raiz.id).toBe('padre-raiz');
    expect(raiz.resultado).toBe('13.03');
    expect(raiz.hojas.map((h) => h.id)).toEqual(['hoja-directa']);
    expect(raiz.subunidades).toHaveLength(1);

    const sub = raiz.subunidades![0];
    expect(sub.id).toBe('subunidad');
    expect(sub.resultado).toBe('15.50');
    expect(sub.pesoComponente).toBe(45);
    expect(sub.hojas.map((h) => h.id)).toEqual(['nieto-1', 'nieto-2']);
  });

  it('en el bimestre en curso una nota faltante es Pendiente y el curso no tiene resultado', () => {
    const r = calcularResultadoBimestre(
      [hoja('a'), hoja('b', { calificada: false, nota: null })],
      cuantitativo,
      true,
    );
    expect(r).toMatchObject({ estado: 'PENDIENTE', resultado: null, valor: null });
    expect(r.unidades[0].hojas[1]).toMatchObject({ estadoResultado: 'PENDIENTE', resultado: null });
  });

  it('en un bimestre cerrado o no iniciado la nota faltante es celda vacía, no Pendiente', () => {
    const r = calcularResultadoBimestre(
      [hoja('a', { calificada: false, nota: null })],
      cuantitativo,
      false,
    );
    expect(r.estado).toBe('VACIO');
    expect(r.unidades[0].hojas[0].estadoResultado).toBe('VACIO');
  });

  it('una exoneración válida sale del cálculo y no se convierte en cero', () => {
    const r = calcularResultadoBimestre(
      [
        hoja('a', { pesoComponente: 50, nota: new Prisma.Decimal(18) }),
        hoja('b', { pesoComponente: 50, cobertura: 'APLICA', calificada: false, nota: null }),
      ],
      cuantitativo,
      true,
    );
    expect(r).toMatchObject({ estado: 'CALIFICADO', resultado: '18.00', exigidos: 1 });
  });

  it('todas las hojas exoneradas dejan el bimestre EXONERADO y sin nota', () => {
    const r = calcularResultadoBimestre(
      [hoja('a', { cobertura: 'APLICA', calificada: false, nota: null })],
      cuantitativo,
      true,
    );
    expect(r).toMatchObject({ estado: 'EXONERADO', resultado: null });
  });

  it('una exoneración NO_VERIFICABLE no es válida: deja el curso sin resultado', () => {
    const r = calcularResultadoBimestre(
      [hoja('a'), hoja('b', { cobertura: 'NO_VERIFICABLE' })],
      cuantitativo,
      true,
    );
    expect(r.resultado).toBeNull();
    expect(r.unidades[0].hojas[1].estadoResultado).toBe('NO_VERIFICABLE');
  });

  it('ignora los borradores y un bimestre sin hojas queda vacío', () => {
    const r = calcularResultadoBimestre(
      [hoja('a', { estado: estado_entregable.BORRADOR })],
      cuantitativo,
      true,
    );
    expect(r).toMatchObject({ estado: 'VACIO', resultado: null, exigidos: 0 });
  });

  it('en régimen cualitativo usa el ordinal institucional con empate hacia abajo', () => {
    const r = calcularResultadoBimestre(
      [hoja('a', { nota: null, nivel: 'A' }), hoja('b', { nota: null, nivel: 'AD' })],
      tipo_registro.CUALITATIVO,
      true,
    );
    expect(r.resultado).toBe('A');
    expect(r.unidades[0].hojas[1].resultado).toBe('AD');
  });
});

describe('calcularCalificacionFinal', () => {
  const calificado = (valor: number) => ({
    estado: 'CALIFICADO' as const,
    valor: new Prisma.Decimal(valor),
  });

  it('promedia solo cuando los cuatro bimestres tienen resultado', () => {
    expect(
      calcularCalificacionFinal(
        [calificado(18), calificado(17), calificado(16), calificado(18)],
        cuantitativo,
      ),
    ).toBe('17.25');
  });

  it('deja la celda vacía si falta un bimestre', () => {
    expect(
      calcularCalificacionFinal(
        [calificado(18), calificado(17), calificado(16), { estado: 'VACIO', valor: null }],
        cuantitativo,
      ),
    ).toBeNull();
  });

  it('un bimestre exonerado tampoco produce una nota final', () => {
    expect(
      calcularCalificacionFinal(
        [calificado(18), { estado: 'EXONERADO', valor: null }],
        cuantitativo,
      ),
    ).toBeNull();
  });
});
