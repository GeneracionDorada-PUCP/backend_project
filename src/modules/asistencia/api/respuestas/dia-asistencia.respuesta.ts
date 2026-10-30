import { ApiProperty } from '@nestjs/swagger';
import type { EstadoAsistencia, TipoDia } from '../../dominio/tipos/asistencia.types.js';
import { ESTADOS_ASISTENCIA } from '../dto/estados-asistencia.js';

const TIPOS_DIA: readonly TipoDia[] = ['FUERA_DEL_ANIO', 'SIN_CLASES', 'FUTURO', 'HOY', 'PASADO'];

/**
 * @description Sección que tutorea la cuenta, tal como la devuelve la API.
 */
export class SeccionAsistenciaRespuesta {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'A' })
  nombre: string;

  @ApiProperty({ example: '1° de secundaria' })
  grado: string;
}

/**
 * @description Primer y último día del año escolar de la sección, ambos incluidos.
 */
export class AnioEscolarAsistenciaRespuesta {
  @ApiProperty({ description: 'Primer día, AAAA-MM-DD', example: '2026-03-01' })
  inicio: string;

  @ApiProperty({ description: 'Último día, AAAA-MM-DD', example: '2026-12-20' })
  fin: string;
}

/**
 * @description Asistencia ya guardada de un alumno.
 */
export class RegistroAsistenciaRespuesta {
  @ApiProperty({ enum: ESTADOS_ASISTENCIA })
  estado: EstadoAsistencia;

  @ApiProperty({ nullable: true, type: String })
  observacion: string | null;
}

/**
 * @description Alumno confirmado de la sección con su asistencia del día.
 */
export class AlumnoAsistenciaRespuesta {
  @ApiProperty({ format: 'uuid' })
  matriculaId: string;

  @ApiProperty()
  nombres: string;

  @ApiProperty()
  apellidoPaterno: string;

  @ApiProperty({ nullable: true, type: String })
  apellidoMaterno: string | null;

  @ApiProperty({ example: '70123456' })
  dni: string;

  @ApiProperty({
    description: 'Null si todavía no se registró la asistencia de este alumno en el día',
    type: () => RegistroAsistenciaRespuesta,
    nullable: true,
  })
  registro: RegistroAsistenciaRespuesta | null;
}

/**
 * @description Asistencia de un día de la sección: quiénes son los alumnos, si ese día se puede
 * editar y lo que se guardó.
 */
export class DiaAsistenciaRespuesta {
  @ApiProperty({ type: () => SeccionAsistenciaRespuesta })
  seccion: SeccionAsistenciaRespuesta;

  @ApiProperty({ description: 'Día consultado, AAAA-MM-DD', example: '2026-10-27' })
  fecha: string;

  @ApiProperty({
    enum: TIPOS_DIA,
    description:
      'FUERA_DEL_ANIO (fuera del año escolar), SIN_CLASES (fin de semana) y FUTURO no traen alumnos; HOY es el único día editable; PASADO es de solo lectura',
  })
  tipoDia: TipoDia;

  @ApiProperty({
    type: () => AnioEscolarAsistenciaRespuesta,
    description: 'Año escolar de la sección; la asistencia solo se registra dentro de este rango',
  })
  anioEscolar: AnioEscolarAsistenciaRespuesta;

  @ApiProperty({ description: 'Verdadero solo si el día es hoy' })
  editable: boolean;

  @ApiProperty({ description: 'Verdadero si ese día ya hay asistencia guardada' })
  registroExiste: boolean;

  @ApiProperty({ type: () => [AlumnoAsistenciaRespuesta] })
  alumnos: AlumnoAsistenciaRespuesta[];
}
