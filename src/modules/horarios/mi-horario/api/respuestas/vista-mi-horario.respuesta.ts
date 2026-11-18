import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FranjaRespuesta } from '../../../armado-horarios/api/respuestas/franja.respuesta.js';
import { EspacioDeClaseRespuesta } from '../../../armado-horarios/api/respuestas/celda-matriz.respuesta.js';
import { EstadoAnioEscolar } from '../../../armado-horarios/dominio/modelo/estado-anio-escolar.js';
import { TipoCelda } from '../../../armado-horarios/dominio/modelo/tipo-celda.js';
import { TipoFila } from '../../../armado-horarios/dominio/modelo/tipo-fila.js';

/**
 * @description Año escolar en el que el docente tiene clases de horarios aprobados.
 */
export class AnioConClasesRespuesta {
  @ApiProperty({ description: 'Identificador del año escolar (UUID)' })
  id: string;

  @ApiProperty({ description: 'Año', example: 2026 })
  anio: number;

  @ApiProperty({
    description: 'Estado del año escolar',
    enum: EstadoAnioEscolar,
    enumName: 'EstadoAnioEscolar',
  })
  activo: EstadoAnioEscolar;
}

/**
 * @description Curso que el docente dicta, con su nombre.
 */
export class CursoDelDocenteRespuesta {
  @ApiProperty({ description: 'Identificador del curso (UUID)' })
  componenteId: string;

  @ApiProperty({ description: 'Nombre del curso', example: 'Matemática' })
  nombre: string;
}

/**
 * @description Sección donde el docente dicta; el aula es la sección.
 */
export class SeccionDelDocenteRespuesta {
  @ApiProperty({ description: 'Identificador de la sección (UUID)' })
  id: string;

  @ApiProperty({ description: 'Nombre de la sección', example: 'A' })
  nombre: string;

  @ApiProperty({ description: 'Nombre del grado', example: '3.° de secundaria' })
  gradoNombre: string;
}

/**
 * @description Celda de la matriz del docente. `VACIA` no tiene clase; `INICIO` es la primera franja
 * de una clase e indica cuántas franjas ocupa; `CONTINUACION` es una franja posterior de la misma
 * clase y se dibuja como parte de la celda de inicio.
 */
export class CeldaMiHorarioRespuesta {
  @ApiProperty({
    description: 'Tipo de celda',
    enum: TipoCelda,
    enumName: 'TipoCeldaMatriz',
  })
  tipo: TipoCelda;

  @ApiPropertyOptional({ description: 'Curso de la clase (solo en INICIO y CONTINUACION)' })
  componenteId?: string;

  @ApiPropertyOptional({ description: 'Sección de la clase (solo en INICIO y CONTINUACION)' })
  seccionId?: string;

  @ApiPropertyOptional({
    description: 'Cantidad de franjas que ocupa la clase (solo en INICIO)',
    example: 2,
  })
  alto?: number;

  @ApiPropertyOptional({
    description:
      'Aula de la clase (solo en INICIO y CONTINUACION): su espacio propio o el aula base de la sección; ausente si no tiene',
    type: () => EspacioDeClaseRespuesta,
  })
  espacio?: EspacioDeClaseRespuesta;
}

/**
 * @description Las cinco celdas de una franja, una por día de lunes a viernes.
 */
export class CeldasPorDiaMiHorarioRespuesta {
  @ApiProperty({ type: () => CeldaMiHorarioRespuesta })
  LUNES: CeldaMiHorarioRespuesta;

  @ApiProperty({ type: () => CeldaMiHorarioRespuesta })
  MARTES: CeldaMiHorarioRespuesta;

  @ApiProperty({ type: () => CeldaMiHorarioRespuesta })
  MIERCOLES: CeldaMiHorarioRespuesta;

  @ApiProperty({ type: () => CeldaMiHorarioRespuesta })
  JUEVES: CeldaMiHorarioRespuesta;

  @ApiProperty({ type: () => CeldaMiHorarioRespuesta })
  VIERNES: CeldaMiHorarioRespuesta;
}

/**
 * @description Fila de la matriz: una franja con sus celdas por día, o un receso entre franjas.
 */
export class FilaMiHorarioRespuesta {
  @ApiProperty({ description: 'Tipo de fila', enum: TipoFila, enumName: 'TipoFila' })
  tipo: TipoFila;

  @ApiPropertyOptional({ description: 'Franja (solo en FRANJA)', type: () => FranjaRespuesta })
  franja?: FranjaRespuesta;

  @ApiPropertyOptional({
    description: 'Celdas de la franja por día (solo en FRANJA)',
    type: () => CeldasPorDiaMiHorarioRespuesta,
  })
  celdas?: CeldasPorDiaMiHorarioRespuesta;

  @ApiPropertyOptional({
    description:
      'Número de la hora pedagógica después de la cual ocurre el receso (solo en RECESO)',
    example: 4,
  })
  despuesDeHora?: number;

  @ApiPropertyOptional({ description: 'Inicio del receso, HH:mm (solo en RECESO)' })
  horaInicio?: string;

  @ApiPropertyOptional({ description: 'Fin del receso, HH:mm (solo en RECESO)' })
  horaFin?: string;

  @ApiPropertyOptional({ description: 'Duración del receso en minutos (solo en RECESO)' })
  duracionMin?: number;
}

/**
 * @description Matriz semanal del docente: una fila por franja y una por receso, en orden.
 */
export class MatrizMiHorarioRespuesta {
  @ApiProperty({ type: () => [FilaMiHorarioRespuesta] })
  filas: readonly FilaMiHorarioRespuesta[];
}

/**
 * @description Semana del docente con sesión, solo con horarios aprobados.
 */
export class VistaMiHorarioRespuesta {
  @ApiProperty({
    description: 'Año mostrado (UUID); null si no hay clases aprobadas',
    nullable: true,
    type: String,
  })
  anioEscolarId: string | null;

  @ApiProperty({ description: 'Año mostrado', nullable: true, type: Number, example: 2026 })
  anio: number | null;

  @ApiProperty({
    description: 'Años en los que el docente tiene clases aprobadas, para cambiar de año',
    type: () => [AnioConClasesRespuesta],
  })
  anios: AnioConClasesRespuesta[];

  @ApiProperty({
    description: 'Matriz semanal; null si no hay nada que dibujar (ver `mensaje`)',
    type: () => MatrizMiHorarioRespuesta,
    nullable: true,
  })
  matriz: MatrizMiHorarioRespuesta | null;

  @ApiProperty({
    description: 'Cursos que dicta, con su nombre',
    type: () => [CursoDelDocenteRespuesta],
  })
  cursos: CursoDelDocenteRespuesta[];

  @ApiProperty({
    description: 'Secciones donde dicta (el aula es la sección)',
    type: () => [SeccionDelDocenteRespuesta],
  })
  secciones: SeccionDelDocenteRespuesta[];

  @ApiProperty({
    description: 'Aprobación más reciente entre los horarios que se muestran; null si no hay',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  fechaUltimaAprobacion: Date | null;

  @ApiProperty({
    description: 'Verdadero si la aprobación más reciente es de hace 7 días o menos',
    example: false,
  })
  cambioReciente: boolean;

  @ApiProperty({
    description:
      'El perfil de docente está activo. Falso (por ejemplo, de licencia): ve su horario igual y la pantalla avisa que está inactivo',
    example: true,
  })
  docenteActivo: boolean;

  @ApiProperty({
    description:
      'Explica por qué no hay matriz (sin clases aprobadas o sin jornada); null si la hay',
    nullable: true,
    type: String,
  })
  mensaje: string | null;
}
