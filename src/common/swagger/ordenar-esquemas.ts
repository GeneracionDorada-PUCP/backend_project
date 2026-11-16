const SUFIJOS_SALIDA = ['Entity', 'Respuesta'];
const SUFIJO_ENTRADA = 'Dto';
const PREFIJOS_DE_ACCION = [
  'Create',
  'Update',
  'Filtro',
  'Asignar',
  'Colocar',
  'Liberar',
  'Reasignar',
  'Generar',
];

const ORDEN_SALIDA = 0;
const ORDEN_ENTRADA = 1;
const ORDEN_OTROS = 2;

function rolDelEsquema(nombre: string): number {
  if (SUFIJOS_SALIDA.some((sufijo) => nombre.endsWith(sufijo))) {
    return ORDEN_SALIDA;
  }
  return nombre.endsWith(SUFIJO_ENTRADA) ? ORDEN_ENTRADA : ORDEN_OTROS;
}

/**
 * Obtiene el recurso al que pertenece un esquema quitando el sufijo (Dto, Entity, Respuesta) y el
 * verbo inicial (Create, Update...). Así `CreateGradoDto`, `UpdateGradoDto` y `GradoEntity`
 * comparten el recurso `Grado`.
 */
export function recursoDelEsquema(nombre: string): string {
  let recurso = nombre;
  for (const sufijo of [...SUFIJOS_SALIDA, SUFIJO_ENTRADA]) {
    if (recurso.endsWith(sufijo)) {
      recurso = recurso.slice(0, -sufijo.length);
      break;
    }
  }
  for (const prefijo of PREFIJOS_DE_ACCION) {
    if (recurso.startsWith(prefijo) && recurso.length > prefijo.length) {
      recurso = recurso.slice(prefijo.length);
      break;
    }
  }
  return recurso || nombre;
}

/**
 * Ordena los esquemas del documento OpenAPI para que Swagger UI los muestre agrupados por recurso:
 * dentro de cada recurso va primero el modelo de salida y luego los DTOs de entrada. Los esquemas
 * que no son modelos ni DTOs (por ejemplo, los enums) van al final.
 */
export function ordenarEsquemas<T>(esquemas: Record<string, T>): Record<string, T> {
  const nombres = Object.keys(esquemas).sort(compararEsquemas);
  return Object.fromEntries(nombres.map((nombre) => [nombre, esquemas[nombre]]));
}

interface ClaveDeEsquema {
  esOtro: number;
  recurso: string;
  rol: number;
}

/**
 * Compara dos nombres de esquema según el criterio de `ordenarEsquemas`: primero los modelos y
 * DTOs agrupados por recurso (el modelo antes que sus DTOs) y al final los demás, como los enums.
 */
export function compararEsquemas(a: string, b: string): number {
  const clave = (nombre: string): ClaveDeEsquema => ({
    esOtro: rolDelEsquema(nombre) === ORDEN_OTROS ? 1 : 0,
    recurso: recursoDelEsquema(nombre),
    rol: rolDelEsquema(nombre),
  });
  const ka = clave(a);
  const kb = clave(b);

  return (
    ka.esOtro - kb.esOtro ||
    ka.recurso.localeCompare(kb.recurso, 'es') ||
    ka.rol - kb.rol ||
    a.localeCompare(b, 'es')
  );
}
