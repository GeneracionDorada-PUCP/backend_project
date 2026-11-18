/**
 * @description Motivos por los que el dominio rechaza una operación sobre los espacios. La capa de
 * aplicación los traduce a respuestas HTTP.
 */
export enum CodigoErrorEspacio {
  ESPACIO_NO_ENCONTRADO = 'ESPACIO_NO_ENCONTRADO',
  ESPACIO_DATOS_INVALIDOS = 'ESPACIO_DATOS_INVALIDOS',
  ESPACIO_NOMBRE_DUPLICADO = 'ESPACIO_NOMBRE_DUPLICADO',
  ESPACIO_CAPACIDAD_INSUFICIENTE = 'ESPACIO_CAPACIDAD_INSUFICIENTE',
  ESPACIO_EN_USO = 'ESPACIO_EN_USO',
}
