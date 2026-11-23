import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DocumentoMatriculaEntity } from './documento-matricula.entity.js';
import { EstadoProcesoMatricula, TipoSolicitudMatricula } from './estado-proceso.js';
import { OrdenPagoEntity, ReferenciaNombreEntity } from './fila-proceso-matricula.entity.js';
import { SeccionVacantesEntity } from './seccion-vacantes.entity.js';
import type { GrupoCampo } from './solicitud-matricula.js';

/**
 * @description Campo de la ficha con su valor anterior y el propuesto por la familia
 */
export class CampoComparadoEntity {
  @ApiProperty({ example: 'domicilioFamiliar' })
  clave: string;

  @ApiProperty({ enum: ['COMPLEMENTARIOS', 'EMERGENCIA', 'SALUD', 'EXONERACIONES'] })
  grupo: GrupoCampo;

  @ApiProperty({ example: 'Domicilio familiar' })
  etiqueta: string;

  @ApiPropertyOptional({ nullable: true, example: 'Jr. Las Palmeras 124 - San Borja' })
  anterior: string | number | boolean | null;

  @ApiPropertyOptional({ nullable: true, example: 'Av. Los Olivos 450 - Surco' })
  propuesto: string | number | boolean | null;

  @ApiProperty({ description: 'true si la familia cambió el valor' })
  modificado: boolean;
}

/**
 * @description Datos básicos del estudiante (solo lectura en la revisión)
 */
export class EstudianteRevisionEntity {
  @ApiProperty()
  id: string;

  @ApiProperty()
  codigoEstudiante: string;

  @ApiProperty()
  nombres: string;

  @ApiProperty()
  apellidoPaterno: string;

  @ApiPropertyOptional({ nullable: true })
  apellidoMaterno: string | null;

  @ApiProperty()
  dni: string;

  @ApiProperty()
  fechaNacimiento: Date;

  @ApiPropertyOptional({ nullable: true })
  genero: string | null;
}

/**
 * @description Tarifas del año usadas para la vista previa de la orden de pago
 */
export class TarifasRevisionEntity {
  @ApiProperty({ description: 'Monto base del derecho de matrícula', example: 950 })
  montoMatricula: number;

  @ApiProperty({ description: 'Monto base de cada pensión', example: 650 })
  montoPension: number;

  @ApiProperty({ example: 10 })
  numeroPensiones: number;

  @ApiProperty({ description: 'Fecha límite que tendrá la orden de pago si se aprueba hoy' })
  fechaLimitePago: Date;
}

/**
 * @description Ficha de matrícula enviada por la familia, preparada para que el encargado la
 * revise, asigne la sección, registre el descuento (AD-H04) y emita la orden de pago
 */
export class RevisionSolicitudEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty({ example: 'SOL-2027-1A2B3C' })
  codigoSolicitud: string;

  @ApiProperty({ enum: TipoSolicitudMatricula })
  tipo: TipoSolicitudMatricula;

  @ApiProperty({ enum: EstadoProcesoMatricula })
  estado: EstadoProcesoMatricula;

  @ApiProperty()
  anioEscolarId: string;

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiPropertyOptional({ nullable: true, description: 'Fecha y hora de envío de la ficha' })
  fechaEnvio: Date | null;

  @ApiProperty({ type: EstudianteRevisionEntity })
  estudiante: EstudianteRevisionEntity;

  @ApiPropertyOptional({ nullable: true, description: 'Apoderado principal' })
  apoderadoPrincipal: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Quién envió la ficha' })
  enviadoPor: string | null;

  @ApiPropertyOptional({ type: ReferenciaNombreEntity, nullable: true })
  gradoDestino: ReferenciaNombreEntity | null;

  @ApiPropertyOptional({ type: ReferenciaNombreEntity, nullable: true })
  gradoActual: ReferenciaNombreEntity | null;

  @ApiPropertyOptional({ nullable: true })
  seccionActual: string | null;

  @ApiProperty({ type: [CampoComparadoEntity] })
  campos: CampoComparadoEntity[];

  @ApiPropertyOptional({ type: DocumentoMatriculaEntity, nullable: true })
  certificadoEducacionFisica: DocumentoMatriculaEntity | null;

  @ApiProperty({ type: [DocumentoMatriculaEntity], description: 'Documentos de admisión' })
  documentos: DocumentoMatriculaEntity[];

  @ApiPropertyOptional({ nullable: true, description: 'Última observación hecha a la familia' })
  observacionAnterior: string | null;

  @ApiProperty({ description: 'Porcentaje de descuento registrado', example: 10 })
  porcentajeDescuento: number;

  @ApiPropertyOptional({ nullable: true, description: 'Motivo del descuento' })
  motivoDescuento: string | null;

  @ApiPropertyOptional({ type: TarifasRevisionEntity, nullable: true })
  tarifas: TarifasRevisionEntity | null;

  @ApiProperty({ type: [SeccionVacantesEntity] })
  seccionesDisponibles: SeccionVacantesEntity[];

  @ApiPropertyOptional({ nullable: true, description: 'Sección sugerida para asignar' })
  seccionSugeridaId: string | null;

  @ApiPropertyOptional({ type: ReferenciaNombreEntity, nullable: true })
  seccionAsignada: ReferenciaNombreEntity | null;

  @ApiProperty({ type: [String], description: 'Impedimentos que bloquean la aprobación' })
  impedimentos: string[];

  @ApiProperty({ type: [String], description: 'Avisos que no bloquean la aprobación' })
  advertencias: string[];

  @ApiPropertyOptional({ type: OrdenPagoEntity, nullable: true })
  ordenPago: OrdenPagoEntity | null;
}
