import { ErrorEspacio } from '../errores/error-espacio.js';
import {
  CAPACIDAD_MAXIMA,
  DESCRIPCION_MAXIMA,
  NOMBRE_MAXIMO,
  NOMBRE_MINIMO,
  TIPOS_ESPACIO,
  type DatosEspacio,
  type TipoEspacio,
} from '../tipos/espacio.types.js';

/** Datos tal como llegan del usuario, antes de validarlos. */
export interface EntradaEspacio {
  nombre: string;
  tipo: string;
  descripcion?: string | null;
  capacidad: number;
}

function esTipoEspacio(valor: string): valor is TipoEspacio {
  return (TIPOS_ESPACIO as readonly string[]).includes(valor);
}

function validarNombre(nombre: string): string {
  const recortado = nombre.trim();
  if (recortado.length < NOMBRE_MINIMO || recortado.length > NOMBRE_MAXIMO) {
    throw ErrorEspacio.datosInvalidos(
      `El nombre debe tener entre ${NOMBRE_MINIMO} y ${NOMBRE_MAXIMO} caracteres.`,
    );
  }
  return recortado;
}

function validarCapacidad(capacidad: number): number {
  if (!Number.isInteger(capacidad) || capacidad < 1 || capacidad > CAPACIDAD_MAXIMA) {
    throw ErrorEspacio.datosInvalidos(
      `La capacidad debe ser un número entero de 1 a ${CAPACIDAD_MAXIMA}.`,
    );
  }
  return capacidad;
}

/** Recorta la descripción; en blanco es `null`. */
function normalizarDescripcion(descripcion: string | null | undefined): string | null {
  const recortada = descripcion?.trim() ?? '';
  if (recortada.length > DESCRIPCION_MAXIMA) {
    throw ErrorEspacio.datosInvalidos(
      `La descripción no puede pasar de ${DESCRIPCION_MAXIMA} caracteres.`,
    );
  }
  return recortada === '' ? null : recortada;
}

/**
 * Valida los datos de un espacio y los deja normalizados: nombre y descripción recortados y una
 * descripción en blanco como `null`.
 *
 * @throws ErrorEspacio `ESPACIO_DATOS_INVALIDOS` si el nombre, el tipo, la capacidad o la descripción no
 * cumplen las reglas.
 */
export function normalizarDatosEspacio(entrada: EntradaEspacio): DatosEspacio {
  const nombre = validarNombre(entrada.nombre);
  if (!esTipoEspacio(entrada.tipo)) {
    throw ErrorEspacio.datosInvalidos('El tipo de espacio no es válido.');
  }
  return {
    nombre,
    tipo: entrada.tipo,
    descripcion: normalizarDescripcion(entrada.descripcion),
    capacidad: validarCapacidad(entrada.capacidad),
  };
}

/**
 * Clave con la que se compara el nombre de dos espacios: minúsculas, sin tildes y con los espacios
 * repetidos colapsados. «Aula  Mágna» y «aula magna» tienen la misma clave.
 */
export function claveDeNombre(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
