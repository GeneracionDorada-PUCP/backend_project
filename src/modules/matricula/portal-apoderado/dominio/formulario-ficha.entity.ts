import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { parentesco } from '@prisma/client';
import { TipoSolicitudMatricula } from '../../matriculas/dominio/estado-proceso.js';
import { ReferenciaNombreEntity } from '../../matriculas/dominio/fila-proceso-matricula.entity.js';

/**
 * @description Contacto para emergencias del estudiante
 */
export class ContactoEmergenciaEntity {
  @ApiProperty({ example: 'Sofía López' })
  nombreCompleto: string;

  @ApiProperty({ enum: parentesco })
  parentesco: parentesco;

  @ApiProperty({ example: '41234567' })
  dni: string;

  @ApiProperty({ example: '912345678' })
  telefono: string;
}

/**
 * @description Datos complementarios del estudiante con los que se precarga el formulario
 */
export class DatosFichaEntity {
  @ApiProperty()
  domicilioFamiliar: string;

  @ApiProperty()
  telefonoContacto: string;

  @ApiProperty({ type: ContactoEmergenciaEntity })
  contactoEmergencia: ContactoEmergenciaEntity;

  @ApiPropertyOptional({ nullable: true })
  tallaCm: number | null;

  @ApiPropertyOptional({ nullable: true })
  pesoKg: number | null;

  @ApiPropertyOptional({ nullable: true })
  grupoSanguineo: string | null;

  @ApiPropertyOptional({ nullable: true })
  alergias: string | null;

  @ApiPropertyOptional({ nullable: true })
  condicionesMedicas: string | null;

  @ApiPropertyOptional({ nullable: true })
  seguroMedico: string | null;

  @ApiProperty()
  exoneracionReligion: boolean;

  @ApiProperty()
  exoneracionEducacionFisica: boolean;
}

/**
 * @description Formulario "Verificación y actualización de datos" de un estudiante
 */
export class FormularioFichaEntity {
  @ApiProperty()
  estudianteId: string;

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

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiProperty({ enum: TipoSolicitudMatricula })
  tipo: TipoSolicitudMatricula;

  @ApiPropertyOptional({ type: ReferenciaNombreEntity, nullable: true })
  gradoDestino: ReferenciaNombreEntity | null;

  @ApiProperty({
    type: [ReferenciaNombreEntity],
    description: 'Grados a los que puede postular (solo admisión)',
  })
  grados: ReferenciaNombreEntity[];

  @ApiPropertyOptional({ type: DatosFichaEntity, nullable: true })
  valores: DatosFichaEntity | null;

  @ApiProperty({ description: 'El grupo sanguíneo ya fue verificado por el colegio' })
  grupoSanguineoVerificado: boolean;

  @ApiProperty({ description: 'Ya tiene aprobada la exoneración de Educación Física' })
  exoneracionEducacionFisicaVigente: boolean;

  @ApiProperty({ description: 'Debe adjuntar documentos de admisión (DNI, partida, etc.)' })
  documentosRequeridos: boolean;

  @ApiPropertyOptional({ nullable: true, description: 'Observación del colegio a corregir' })
  observacion: string | null;

  @ApiPropertyOptional({
    type: [String],
    description: 'Documentos PDF adjuntados en un envío anterior',
  })
  documentosPrevios?: string[];
}

/**
 * @description Opciones para inscribir a un estudiante nuevo
 */
export class OpcionesAdmisionEntity {
  @ApiProperty()
  anioEscolarId: string;

  @ApiProperty({ example: 2027 })
  anio: number;

  @ApiProperty({ type: [ReferenciaNombreEntity] })
  grados: ReferenciaNombreEntity[];
}

/**
 * @description Resultado del envío de la ficha
 */
export class SolicitudEnviadaEntity {
  @ApiProperty()
  matriculaId: string;

  @ApiProperty()
  estudianteId: string;

  @ApiProperty()
  fechaEnvio: Date;
}
