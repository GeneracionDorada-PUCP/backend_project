import type { estado_entregable, estado_periodo, tipo_registro } from '@prisma/client';

/**
 * Estado de una celda de la libreta (AC-H07):
 * - CALIFICADO: hay resultado registrado.
 * - PENDIENTE: falta resultado en el bimestre en curso.
 * - VACIO: falta resultado en un bimestre cerrado o no iniciado; se muestra vacío.
 * - EXONERADO: exoneración válida; no tiene nota y no se reemplaza por cero.
 * - NO_VERIFICABLE: la exoneración no se puede comprobar; no cuenta como válida.
 * - NO_TRABAJADA: la competencia no se trabajó en el periodo.
 */
export type EstadoCeldaLibreta =
  'CALIFICADO' | 'PENDIENTE' | 'VACIO' | 'EXONERADO' | 'NO_VERIFICABLE' | 'NO_TRABAJADA';

export interface HojaLibreta {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: estado_entregable;
  pesoComponente: number;
  fechaLimite: Date | null;
  /** Competencia principal; `competencias` trae todas las que evalúa. */
  competencia: { id: string; nombre: string } | null;
  competencias?: { id: string; nombre: string }[];
  unidad: string | null;
  estadoResultado: EstadoCeldaLibreta;
  resultado: string | null;
}

export interface UnidadLibreta {
  id: string | null;
  titulo: string;
  descripcion?: string | null;
  pesoComponente: number | null;
  padreId?: string | null;
  resultado: string | null;
  subunidades?: UnidadLibreta[];
  hojas: HojaLibreta[];
}

export interface BimestreCursoLibreta {
  periodoAcademicoId: string;
  orden: number;
  estado: EstadoCeldaLibreta;
  resultado: string | null;
  calificados: number;
  exigidos: number;
  unidades: UnidadLibreta[];
}

export interface CursoLibreta {
  asignacionCursoId: string;
  curso: string;
  areaCurricular: string | null;
  docente: string;
  horasSemanales: number;
  /** Falso cuando el usuario solo puede ver el resultado del curso, no sus entregables. */
  detalleDisponible: boolean;
  bimestres: BimestreCursoLibreta[];
  /**
   * Promedio de los bimestres, presente solo cuando todos tienen resultado (AC-H07). Es
   * referencial: no es una nota anual oficial ni una decisión de promoción.
   */
  calificacionFinal: string | null;
}

export interface CeldaCompetenciaLibreta {
  periodoAcademicoId: string;
  orden: number;
  estado: EstadoCeldaLibreta;
  resultado: string | null;
  nivelLogro: string | null;
}

export interface CompetenciaLibreta {
  competenciaId: string;
  competencia: string;
  cursos: string[];
  docentes: string[];
  areaCurricular?: string | null;
  bimestres: CeldaCompetenciaLibreta[];
  calificacionFinal?: string | null;
  /** Todos los bimestres tienen un resultado oficial o una exoneración válida. */
  completo: boolean;
}

export interface PeriodoLibreta {
  id: string;
  orden: number;
  estado: estado_periodo;
}

export interface ComportamientoPeriodoLibreta {
  periodoAcademicoId: string;
  orden: number;
  nota: 'AD' | 'A' | 'B' | 'C' | null;
  observacion?: string | null;
}

export interface ApreciacionTutorLibreta {
  periodoAcademicoId: string;
  orden: number;
  texto: string | null;
}

export interface LibretaNotasRespuesta {
  matriculaId: string;
  estudiante: {
    id: string;
    codigo: string;
    nombre: string;
    dni: string | null;
    correo: string | null;
  };
  grado: string;
  seccion: string;
  tutor: string | null;
  anioEscolarId: string;
  anio: number;
  tipoRegistro: tipo_registro | null;
  periodos: PeriodoLibreta[];
  cursos: CursoLibreta[];
  competencias: CompetenciaLibreta[];
  comportamiento?: ComportamientoPeriodoLibreta[];
  apreciaciones?: ApreciacionTutorLibreta[];
  /** No existe regla institucional cerrada: nunca se genera nota anual ni promoción oficial. */
  resultadoAnualOficial: null;
  observaciones: string[];
}

export interface AnioLibreta {
  id: string;
  anio: number;
  estado: string;
}

export interface EstudianteLibreta {
  matriculaId: string;
  estudianteId: string;
  codigo: string;
  nombre: string;
  dni: string | null;
  correo: string | null;
  grado: string;
  seccion: string;
  anioEscolarId: string;
  anio: number;
}
