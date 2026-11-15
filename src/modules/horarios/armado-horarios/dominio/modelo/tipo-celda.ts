/**
 * @description Qué hay en una celda de la matriz: nada, el inicio de una clase (con la cantidad de
 * franjas que ocupa) o una franja posterior que continúa la misma clase.
 */
export enum TipoCelda {
  VACIA = 'VACIA',
  INICIO = 'INICIO',
  CONTINUACION = 'CONTINUACION',
}
