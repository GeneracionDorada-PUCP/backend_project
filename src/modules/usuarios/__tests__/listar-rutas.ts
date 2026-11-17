import type { Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';

const METODOS_HTTP = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];

/** Normaliza una ruta a `/a/b/c`: sin barras repetidas ni final. */
function unir(...partes: string[]): string {
  const ruta = partes
    .flatMap((parte) => parte.split('/'))
    .filter((segmento) => segmento !== '')
    .join('/');
  return `/${ruta}`;
}

/** Rutas HTTP que declara un controlador, con el formato `GET /docentes/me/asignaciones`. */
export function rutasDe(controlador: Type<unknown>): string[] {
  const base = Reflect.getMetadata(PATH_METADATA, controlador) as string | string[] | undefined;
  const prefijo = Array.isArray(base) ? (base[0] ?? '') : (base ?? '');
  const prototipo = controlador.prototype as Record<string, unknown>;

  return Object.getOwnPropertyNames(prototipo)
    .filter((nombre) => nombre !== 'constructor' && typeof prototipo[nombre] === 'function')
    .flatMap((nombre) => {
      const manejador = prototipo[nombre] as object;
      const metodo = Reflect.getMetadata(METHOD_METADATA, manejador) as number | undefined;
      if (metodo === undefined) {
        return [];
      }
      const ruta = Reflect.getMetadata(PATH_METADATA, manejador) as string | string[] | undefined;
      const subruta = Array.isArray(ruta) ? (ruta[0] ?? '') : (ruta ?? '');
      return [`${METODOS_HTTP[metodo] ?? String(metodo)} ${unir(prefijo, subruta)}`];
    });
}

/** Rutas de varios controladores, sin repetidas y ordenadas. */
export function listarRutas(controladores: Type<unknown>[]): string[] {
  return [...new Set(controladores.flatMap(rutasDe))].sort();
}
