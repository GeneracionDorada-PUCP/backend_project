import { Prisma, estado_evidencia, tipo_registro } from '@prisma/client';

export type DecimalLike = Prisma.Decimal | number | string;

export interface ValorPonderado {
  valor: DecimalLike;
  peso: DecimalLike;
}

export interface EquivalenciaConNivel {
  nivelLogroId: string;
  nombre: string;
  valorOrdinal: number;
  valorMinimo: DecimalLike;
  valorMaximo: DecimalLike;
}

export interface ResultadoNotaNumerica {
  promedioExacto: Prisma.Decimal;
  promedioMostrado: string;
  equivalencia: EquivalenciaConNivel;
}

export interface NivelCualitativo {
  id: string;
  nombre: string;
}

const ORDINAL_CUALITATIVO: Record<string, number> = { C: 0, B: 1, A: 2, AD: 3 };

/** Promedia C=0, B=1, A=2 y AD=3; los empates x.5 se resuelven hacia abajo. */
export function consolidarPromedioCualitativo(
  niveles: NivelCualitativo[],
): { promedioExacto: Prisma.Decimal; nivel: NivelCualitativo; valorOrdinal: number } | null {
  if (!niveles.length) {
    return null;
  }
  const valores = niveles.map((nivel) => {
    const valor = ORDINAL_CUALITATIVO[nivel.nombre.toUpperCase()];
    if (valor === undefined) {
      throw new Error(`Nivel de logro cualitativo inválido: ${nivel.nombre}`);
    }
    return valor;
  });
  const promedioExacto = calcularPromedioNumerico(valores)!;
  const { ordinal, nombre } = resolverNivelCualitativo(promedioExacto);
  const nivel = niveles.find((item) => item.nombre.toUpperCase() === nombre);
  if (!nivel) {
    throw new Error('No existe nivel institucional para el promedio cualitativo');
  }
  return { promedioExacto, nivel, valorOrdinal: ordinal };
}

/** Valor ordinal institucional de un nivel de logro (C=0, B=1, A=2, AD=3). */
export function ordinalDeNivel(nombre: string): number | null {
  return ORDINAL_CUALITATIVO[nombre.toUpperCase()] ?? null;
}

/**
 * Traduce un promedio ordinal al nivel institucional. Decimal#round usa half-up; restar una
 * fracción mínima conserva los valores no empatados y transforma exactamente n.5 en n, como
 * exige la regla institucional.
 */
export function resolverNivelCualitativo(promedio: DecimalLike): {
  ordinal: number;
  nombre: string;
} {
  const ordinal = new Prisma.Decimal(promedio).plus('0.499999999').floor().toNumber();
  const nombre = Object.entries(ORDINAL_CUALITATIVO).find(([, valor]) => valor === ordinal)?.[0];
  if (!nombre) {
    throw new Error('No existe nivel institucional para el promedio cualitativo');
  }
  return { ordinal, nombre };
}

/** Evidencia mínima para decidir si guarda el valor que exige el régimen del año. */
export interface EvidenciaEvaluable {
  estado: estado_evidencia;
  nota_original: DecimalLike | null;
  nivel_logro_id: string | null;
}

/** Una evidencia cuenta solo si guarda el valor del régimen del año; nunca se inventa. */
export function evidenciaCalificada(
  evidencia: EvidenciaEvaluable,
  tipoRegistro: tipo_registro,
): boolean {
  return (
    evidencia.estado === estado_evidencia.CALIFICADA &&
    (tipoRegistro === tipo_registro.CUANTITATIVO
      ? evidencia.nota_original !== null
      : evidencia.nivel_logro_id !== null)
  );
}

/**
 * Normaliza una nota cuantitativa. El valor vacío representa PENDIENTE y no cero.
 * La validación se mantiene en dominio para que no dependa únicamente de ValidationPipe.
 */
export function normalizarNotaCuantitativa(valor: unknown): Prisma.Decimal | null {
  if (valor === undefined || valor === null || valor === '') {
    return null;
  }
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error('La nota debe ser un número');
  }

  const decimal = new Prisma.Decimal(valor);
  if (decimal.lt(0) || decimal.gt(20)) {
    throw new Error('La nota debe estar entre 0 y 20');
  }
  if (decimal.decimalPlaces() > 2) {
    throw new Error('La nota puede tener como máximo dos decimales');
  }
  return decimal;
}

/**
 * Clasifica sin redondear el promedio. Las fronteras se obtienen de los mínimos
 * configurados; el máximo guardado solo se usa para la frontera absoluta superior.
 * Esto conserva tablas históricas enteras (0-10, 11-13, ...) y permite clasificar
 * promedios decimales sin huecos artificiales.
 */
export function clasificarPromedio(
  promedio: DecimalLike,
  equivalencias: EquivalenciaConNivel[],
): EquivalenciaConNivel | null {
  const valor = new Prisma.Decimal(promedio);
  const ordenadas = [...equivalencias].sort((a, b) =>
    new Prisma.Decimal(a.valorMinimo).comparedTo(new Prisma.Decimal(b.valorMinimo)),
  );

  for (let i = 0; i < ordenadas.length; i += 1) {
    const actual = ordenadas[i];
    const minimo = new Prisma.Decimal(actual.valorMinimo);
    const siguiente = ordenadas[i + 1];
    const dentro = siguiente
      ? valor.gte(minimo) && valor.lt(new Prisma.Decimal(siguiente.valorMinimo))
      : valor.gte(minimo) && valor.lte(new Prisma.Decimal(actual.valorMaximo));
    if (dentro) {
      return actual;
    }
  }
  return null;
}

/**
 * Redondea una nota cuantitativa al entero, hacia arriba desde la mitad: 10.5 se muestra 11 y
 * 10.4 se muestra 10. La nota redondeada es la que se ve y la que se convierte a nivel de logro.
 */
export function redondearNota(valor: DecimalLike): Prisma.Decimal {
  return new Prisma.Decimal(valor).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
}

/** Nota cuantitativa redondeada, lista para mostrarla. */
export function formatearNotaCuantitativa(valor: DecimalLike): string {
  return redondearNota(valor).toFixed(0);
}

export function calcularPromedioNumerico(valores: DecimalLike[]): Prisma.Decimal | null {
  if (!valores.length) {
    return null;
  }
  return valores
    .map((valor) => new Prisma.Decimal(valor))
    .reduce((total, valor) => total.plus(valor), new Prisma.Decimal(0))
    .div(valores.length);
}

export function calcularPromedioPonderado(valores: ValorPonderado[]): Prisma.Decimal | null {
  if (!valores.length) {
    return null;
  }
  const totalPeso = valores.reduce(
    (total, item) => total.plus(new Prisma.Decimal(item.peso)),
    new Prisma.Decimal(0),
  );
  if (totalPeso.isZero()) {
    return null;
  }
  const total = valores.reduce(
    (acumulado, item) =>
      acumulado.plus(new Prisma.Decimal(item.valor).mul(new Prisma.Decimal(item.peso))),
    new Prisma.Decimal(0),
  );
  return total.div(totalPeso);
}

export function consolidarPromedioNumericoPonderado(
  valores: ValorPonderado[],
  equivalencias: EquivalenciaConNivel[],
): ResultadoNotaNumerica | null {
  const promedioExacto = calcularPromedioPonderado(valores);
  if (!promedioExacto) {
    return null;
  }
  // La conversión a nivel usa la nota redondeada, la misma que se muestra
  const promedioRedondeado = redondearNota(promedioExacto);
  const equivalencia = clasificarPromedio(promedioRedondeado, equivalencias);
  if (!equivalencia) {
    throw new Error('El promedio no pertenece a ninguna equivalencia configurada');
  }
  return {
    promedioExacto,
    promedioMostrado: promedioRedondeado.toFixed(0),
    equivalencia,
  };
}

export function consolidarPromedioCualitativoPonderado(
  niveles: Array<{ nivel: NivelCualitativo; peso: DecimalLike }>,
): { promedioExacto: Prisma.Decimal; nivel: NivelCualitativo; valorOrdinal: number } | null {
  if (!niveles.length) {
    return null;
  }
  const valores = niveles.map(({ nivel, peso }) => {
    const valor = ORDINAL_CUALITATIVO[nivel.nombre.toUpperCase()];
    if (valor === undefined) {
      throw new Error(`Nivel de logro cualitativo inválido: ${nivel.nombre}`);
    }
    return { valor, peso };
  });
  const promedioExacto = calcularPromedioPonderado(valores);
  if (!promedioExacto) {
    return null;
  }
  const { ordinal, nombre } = resolverNivelCualitativo(promedioExacto);
  const nivel = niveles.find((item) => item.nivel.nombre.toUpperCase() === nombre)?.nivel;
  if (!nivel) {
    throw new Error('No existe nivel institucional para el promedio cualitativo');
  }
  return { promedioExacto, nivel, valorOrdinal: ordinal };
}

export function consolidarPromedioNumerico(
  valores: DecimalLike[],
  equivalencias: EquivalenciaConNivel[],
): ResultadoNotaNumerica | null {
  const promedioExacto = calcularPromedioNumerico(valores);
  if (!promedioExacto) {
    return null;
  }
  // La conversión a nivel usa la nota redondeada, la misma que se muestra
  const promedioRedondeado = redondearNota(promedioExacto);
  const equivalencia = clasificarPromedio(promedioRedondeado, equivalencias);
  if (!equivalencia) {
    throw new Error('El promedio no pertenece a ninguna equivalencia configurada');
  }
  return {
    promedioExacto,
    promedioMostrado: promedioRedondeado.toFixed(0),
    equivalencia,
  };
}
