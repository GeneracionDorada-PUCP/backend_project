import type { EstadoHorario } from '../dominio/modelo/estado-horario.js';
import type {
  AulaBase,
  DocenteResumen,
  EspacioResumen,
  SeccionResumen,
} from '../dominio/tipos/consultas.types.js';
import type { Advertencia, AvanceCurso, Cruce } from '../dominio/tipos/horario.types.js';
import type { Matriz } from '../dominio/tipos/matriz.types.js';

/** Sección con el estado de su horario; null si todavía no tiene uno. */
export interface SeccionConEstadoHorario {
  seccion: SeccionResumen;
  estadoHorario: EstadoHorario | null;
}

/** Todo lo que la pantalla necesita para mostrar el horario de una sección. */
export interface VistaHorario {
  seccion: SeccionResumen;
  existe: boolean;
  estado: EstadoHorario | null;
  aprobadoPorId: string | null;
  fechaAprobacion: Date | null;
  matriz: Matriz | null;
  cursos: readonly AvanceCurso[];
  docentes: readonly DocenteResumen[];
  /** Cambios de configuración que dejaron el horario desactualizado; vacío si todo está al día. */
  advertencias: readonly Advertencia[];
  completo: boolean;
}

export interface DisponibilidadDocente {
  docente: DocenteResumen;
  cruces: readonly Cruce[];
}

/**
 * Disponibilidad para colocar un curso en unas franjas: los cruces de la sección y, por cada
 * docente habilitado, sus cruces. Si el curso ya tiene docente en el horario, solo se ofrece ese.
 */
export interface VistaDisponibilidad {
  docenteFijoId: string | null;
  crucesSeccion: readonly Cruce[];
  docentes: readonly DisponibilidadDocente[];
}

/**
 * Docentes que podrían dictar un curso ya asignado en el horario, para poder cambiar el docente:
 * los habilitados para el curso y, por cada uno, los cruces que tendría en todas las clases del
 * curso en esta sección.
 */
export interface VistaDocentesCurso {
  docenteActualId: string | null;
  docentes: readonly DisponibilidadDocente[];
}

/** Por qué un espacio no se puede elegir para una clase. */
export interface MotivoEspacioNoDisponible {
  codigo: 'OCUPADO' | 'CAPACIDAD_INSUFICIENTE';
  mensaje: string;
  /** Sección que ocupa el espacio, cuando el motivo es `OCUPADO`. */
  seccionId?: string;
}

export interface EspacioNoDisponible {
  espacio: EspacioResumen;
  motivo: MotivoEspacioNoDisponible;
}

/**
 * Espacios que se pueden elegir para una clase en unas franjas: los disponibles y, aparte, los que no
 * se pueden elegir con su motivo. El aula base de la sección no se repite: es la opción por defecto.
 */
export interface VistaEspacios {
  aulaBase: AulaBase | null;
  /** Otra sección que ya usa el aula base en esas franjas; null si está libre o no hay aula base. */
  aulaBaseOcupada: { seccionId?: string; mensaje: string } | null;
  disponibles: readonly EspacioResumen[];
  noDisponibles: readonly EspacioNoDisponible[];
}
