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

/**
 * Valida los datos de un espacio y los deja normalizados: nombre y descripción recortados y una
 * descripción en blanco como `null`.
 *
 * @throws ErrorEspacio `ESPACIO_DATOS_INVALIDOS` si el nombre, el tipo, la capacidad o la descripción no
 * cumplen las reglas.
 */
export function normalizarDatosEspacio(entrada: EntradaEspacio): DatosEspacio {
  const nombre = entrada.nombre.trim();
  if (nombre.length < NOMBRE_MINIMO || nombre.length > NOMBRE_MAXIMO) {
    throw ErrorEspacio.datosInvalidos(
      `El nombre debe tener entre ${NOMBRE_MINIMO} y ${NOMBRE_MAXIMO} caracteres.`,
    );
  }
  if (!esTipoEspacio(entrada.tipo)) {
    throw ErrorEspacio.datosInvalidos('El tipo de espacio no es válido.');
  }
  if (
    !Number.isInteger(entrada.capacidad) ||
    entrada.capacidad < 1 ||
    entrada.capacidad > CAPACIDAD_MAXIMA
  ) {
    throw ErrorEspacio.datosInvalidos(
      `La capacidad debe ser un número entero de 1 a ${CAPACIDAD_MAXIMA}.`,
    );
  }
  const descripcion = entrada.descripcion?.trim() ?? '';
  if (descripcion.length > DESCRIPCION_MAXIMA) {
    throw ErrorEspacio.datosInvalidos(
      `La descripción no puede pasar de ${DESCRIPCION_MAXIMA} caracteres.`,
    );
  }
  return {
    nombre,
    tipo: entrada.tipo,
    descripcion: descripcion === '' ? null : descripcion,
    capacidad: entrada.capacidad,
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
