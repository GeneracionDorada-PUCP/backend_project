/** Datos personales que una edición puede traer; `undefined` significa «no se toca». */
export interface DatosPersonaEditables {
  nombres?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string | null;
  dni?: string;
  fechaNacimiento?: Date;
  genero?: string;
  direccion?: string | null;
  telefono?: string | null;
  correo?: string | null;
}

/** Cambios ya normalizados que se escriben en la persona; solo trae los campos que se enviaron. */
export type CambiosPersona = DatosPersonaEditables;

/**
 * Normaliza lo que se quiere cambiar de una persona: recorta los textos, guarda como nulo un dato opcional vacío y
 * deja el correo recortado y en minúsculas. Lo comparten las ediciones de docentes, estudiantes y apoderados.
 */
export function cambiosDePersona(datos: DatosPersonaEditables): CambiosPersona {
  const cambios: CambiosPersona = {};
  if (datos.nombres !== undefined) {
    cambios.nombres = datos.nombres.trim();
  }
  if (datos.apellidoPaterno !== undefined) {
    cambios.apellidoPaterno = datos.apellidoPaterno.trim();
  }
  if (datos.apellidoMaterno !== undefined) {
    cambios.apellidoMaterno = datos.apellidoMaterno?.trim() ?? null;
  }
  if (datos.dni !== undefined) {
    cambios.dni = datos.dni.trim();
  }
  if (datos.fechaNacimiento !== undefined) {
    cambios.fechaNacimiento = datos.fechaNacimiento;
  }
  if (datos.genero !== undefined) {
    cambios.genero = datos.genero.trim();
  }
  if (datos.direccion !== undefined) {
    cambios.direccion = datos.direccion?.trim() ?? null;
  }
  if (datos.telefono !== undefined) {
    cambios.telefono = datos.telefono?.trim() ?? null;
  }
  if (datos.correo !== undefined) {
    cambios.correo = datos.correo?.trim().toLowerCase() ?? null;
  }
  return cambios;
}
