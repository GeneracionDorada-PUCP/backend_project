import {
  NOTA_MAXIMA_ESCALA,
  NOTA_MINIMA_ESCALA,
  NivelLogroCatalogo,
  RangoEquivalencia,
  condicion_nivel_logro,
} from './configuracion-evaluacion.types.js';

function formatear(valor: number): string {
  return String(valor);
}

/**
 * Valida la tabla de equivalencias entre la nota vigesimal y los niveles AD, A, B y C.
 *
 * La tabla es válida cuando tiene un rango por cada nivel del catálogo, cada rango está dentro
 * de la escala (0 a 20) y los rangos, ordenados de C a AD, cubren la escala completa de forma
 * continua: sin solapamientos ni vacíos.
 *
 * @param rangos rangos que escribió el director
 * @param niveles catálogo oficial de niveles de logro
 * @returns los mensajes de error en español; una lista vacía significa que la tabla es válida
 */
export function validarTablaEquivalencias(
  rangos: RangoEquivalencia[],
  niveles: NivelLogroCatalogo[],
): string[] {
  const errores: string[] = [];
  const nivelesPorId = new Map(niveles.map((nivel) => [nivel.id, nivel]));

  // 1. Cada nivel del catálogo debe aparecer una sola vez y no pueden venir niveles desconocidos.
  const conteo = new Map<string, number>();
  for (const rango of rangos) {
    if (!nivelesPorId.has(rango.nivelLogroId)) {
      errores.push('La tabla incluye un nivel de logro que no existe en el catálogo.');
      continue;
    }
    conteo.set(rango.nivelLogroId, (conteo.get(rango.nivelLogroId) ?? 0) + 1);
  }
  for (const nivel of niveles) {
    const cantidad = conteo.get(nivel.id) ?? 0;
    if (cantidad === 0) {
      errores.push(`Falta definir el rango del nivel ${nivel.nombre}.`);
    } else if (cantidad > 1) {
      errores.push(`El nivel ${nivel.nombre} está repetido en la tabla.`);
    }
  }
  if (errores.length > 0) {
    return errores;
  }

  // 2. Cada rango debe ser coherente por sí solo.
  for (const rango of rangos) {
    const nombre = nivelesPorId.get(rango.nivelLogroId)?.nombre ?? '';
    const valores = [rango.valorMinimo, rango.valorMaximo];

    if (valores.some((valor) => !Number.isFinite(valor))) {
      errores.push(`El nivel ${nombre} debe tener nota mínima y nota máxima.`);
      continue;
    }
    if (
      valores.some(
        (valor) =>
          Number.isFinite(valor) &&
          !Number.isInteger(valor) &&
          `${valor}`.split('.')[1]?.length > 2,
      )
    ) {
      errores.push(`Las notas del nivel ${nombre} deben ser números enteros.`);
      continue;
    }
    if (valores.some((valor) => valor < NOTA_MINIMA_ESCALA || valor > NOTA_MAXIMA_ESCALA)) {
      errores.push(
        `Las notas del nivel ${nombre} deben estar entre ${NOTA_MINIMA_ESCALA} y ${NOTA_MAXIMA_ESCALA}.`,
      );
      continue;
    }
    if (rango.valorMinimo > rango.valorMaximo) {
      errores.push(`En el nivel ${nombre}, la nota mínima no puede ser mayor que la máxima.`);
    }
  }
  if (errores.length > 0) {
    return errores;
  }

  // 3. De C a AD, cada rango debe empezar justo donde termina el anterior.
  const ordenados = [...rangos].sort(
    (a, b) =>
      (nivelesPorId.get(a.nivelLogroId)?.valorOrdinal ?? 0) -
      (nivelesPorId.get(b.nivelLogroId)?.valorOrdinal ?? 0),
  );
  const nombreDe = (rango: RangoEquivalencia): string =>
    nivelesPorId.get(rango.nivelLogroId)?.nombre ?? '';

  const primero = ordenados[0];
  if (primero.valorMinimo !== NOTA_MINIMA_ESCALA) {
    errores.push(
      `El nivel ${nombreDe(primero)} debe empezar en ${formatear(NOTA_MINIMA_ESCALA)} para cubrir toda la escala.`,
    );
  }

  for (let indice = 1; indice < ordenados.length; indice++) {
    const anterior = ordenados[indice - 1];
    const actual = ordenados[indice];
    const real = actual.valorMinimo;
    const esperado = Number(
      (
        anterior.valorMaximo +
        (Number.isInteger(anterior.valorMaximo) && Number.isInteger(real) ? 1 : 0.01)
      ).toFixed(2),
    );

    if (real < esperado) {
      errores.push(
        `Los niveles ${nombreDe(anterior)} y ${nombreDe(actual)} se solapan: ${nombreDe(actual)} debe empezar en ${formatear(esperado)}.`,
      );
    } else if (real > esperado) {
      errores.push(
        `Hay un vacío entre los niveles ${nombreDe(anterior)} y ${nombreDe(actual)}: ${nombreDe(actual)} debe empezar en ${formatear(esperado)}.`,
      );
    }
  }

  const ultimo = ordenados[ordenados.length - 1];
  if (ultimo.valorMaximo !== NOTA_MAXIMA_ESCALA) {
    errores.push(
      `El nivel ${nombreDe(ultimo)} debe terminar en ${formatear(NOTA_MAXIMA_ESCALA)} para cubrir toda la escala.`,
    );
  }

  return errores;
}

/**
 * Calcula la nota mínima aprobatoria: la nota mínima del nivel más bajo que no es desaprobatorio.
 *
 * @returns la nota, o null si ningún nivel es aprobatorio
 */
export function calcularNotaMinimaAprobatoria(
  rangos: RangoEquivalencia[],
  niveles: NivelLogroCatalogo[],
): number | null {
  const desaprobados = new Set(
    niveles
      .filter((nivel) => nivel.condicion === condicion_nivel_logro.DESAPROBADO)
      .map((nivel) => nivel.id),
  );
  const minimos = rangos
    .filter((rango) => !desaprobados.has(rango.nivelLogroId))
    .map((rango) => rango.valorMinimo);

  return minimos.length > 0 ? Math.min(...minimos) : null;
}
