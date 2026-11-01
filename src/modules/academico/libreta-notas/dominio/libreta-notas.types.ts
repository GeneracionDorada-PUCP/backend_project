import type { estado_evidencia, estado_periodo, tipo_registro } from '@prisma/client';

export interface PeriodoLibreta {
  id: string;
  orden: number;
  estado: estado_periodo;
}

export interface NivelLibreta {
  nombre: string;
  valorOrdinal: number;
}

export interface EvidenciaLibreta {
  estado: estado_evidencia;
  nota: number | null;
  nivel: NivelLibreta | null;
}

export interface EntregableLibreta {
  id: string;
  asignacionCursoId: string;
  periodoId: string;
  titulo: string;
  descripcion: string | null;
  padreId: string | null;
  peso: number;
  estado: string;
  evidencia: EvidenciaLibreta | null;
}

export interface CursoLibretaBase {
  asignacionCursoId: string;
  nombre: string;
  docente: string;
}

export interface EquivalenciaLibreta {
  nivel: string;
  minimo: number;
  maximo: number;
}

export interface DatosLibretaNotas {
  anioEscolar: { id: string; anio: number };
  matricula: { id: string; estudianteId: string; codigo: string; nombre: string; seccion: string; grado: string; dni: string; correo: string | null };
  periodos: PeriodoLibreta[];
  tipoRegistro: tipo_registro | null;
  equivalencias: EquivalenciaLibreta[];
  cursos: Array<CursoLibretaBase & { entregables: EntregableLibreta[] }>;
}

export interface OpcionAnioLibreta {
  id: string;
  anio: number;
  estado: string;
}

export interface OpcionEstudianteLibreta {
  matriculaId: string;
  estudianteId: string;
  codigo: string;
  nombre: string;
  seccion: string;
  grado: string;
  anioEscolarId: string;
  anio: number;
  correo: string | null;
  dni: string;
}

export interface OpcionCursoLibreta {
  asignacionCursoId: string;
  nombre: string;
  docente: string;
  seccionId: string;
  seccion: string;
  grado: string;
  anioEscolarId: string;
  anio: number;
  alumnos: number;
}

export interface ResultadoEntregableLibreta {
  id: string;
  titulo: string;
  descripcion: string | null;
  periodoOrden: number;
  grupo: string[];
  esGrupo: boolean;
  pesoEfectivo: number;
  pesoComponente: number;
  resultado: number | string | null;
  estadoResultado: 'CALIFICADO' | 'EXONERADO' | 'PENDIENTE' | 'SIN_REGISTRO';
}

export interface ResultadoPeriodoLibreta {
  orden: number;
  resultado: number | string | null;
  calificacionesRegistradas: number;
  totalEntregables: number;
}

export interface CursoLibretaRespuesta {
  asignacionCursoId: string;
  nombre: string;
  docente: string;
  periodos: ResultadoPeriodoLibreta[];
  resultadoFinal: number | string | null;
  entregables: ResultadoEntregableLibreta[];
}
