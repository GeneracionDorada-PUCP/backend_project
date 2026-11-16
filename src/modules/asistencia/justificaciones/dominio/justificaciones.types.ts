import type { EstadoAsistencia } from '../../compartido/dominio/tipos/asistencia-comun.types.js';

export type MotivoJustificacion =
  | 'ENFERMEDAD'
  | 'CITA_MEDICA'
  | 'EMERGENCIA_FAMILIAR'
  | 'FALLECIMIENTO_DE_FAMILIAR'
  | 'PROBLEMA_DE_TRANSPORTE'
  | 'VIAJE_FAMILIAR'
  | 'OTRO';

export interface IncidenciaJustificable {
  registroAsistenciaId: string;
  fecha: string;
  estado: Extract<EstadoAsistencia, 'TARDANZA' | 'AUSENTE'>;
  matriculaId: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  dni: string;
  justificacion: {
    id: string;
    motivo: MotivoJustificacion;
    fecha: string;
    justificadaPor: string;
    fechaModificacion: string;
  } | null;
}
