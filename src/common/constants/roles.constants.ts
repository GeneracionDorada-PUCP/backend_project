/**
 * @description Constantes y enums con los nombres exactos de los roles del sistema según la base de datos.
 * Evita el uso de cadenas mágicas en decoradores y guardias de autorización.
 */
export const Rol = {
  DIRECTOR: 'Director',
  ADMINISTRADOR: 'Administrador',
  DOCENTE: 'Docente',
  TUTOR: 'Tutor',
  ESTUDIANTE: 'Estudiante',
  APODERADO: 'Apoderado',
} as const;

export type RolTipo = (typeof Rol)[keyof typeof Rol];

export enum RolSistema {
  DIRECTOR = 'Director',
  ADMINISTRADOR = 'Administrador',
  DOCENTE = 'Docente',
  TUTOR = 'Tutor',
  ESTUDIANTE = 'Estudiante',
  APODERADO = 'Apoderado',
}
