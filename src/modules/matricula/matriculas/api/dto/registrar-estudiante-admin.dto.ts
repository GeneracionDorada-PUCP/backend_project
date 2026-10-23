import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { parentesco } from '@prisma/client';
import { GENEROS } from '../../../portal-apoderado/api/dto/inscribir-estudiante.dto.js';
import type { DatosRegistroEstudianteAdmin, ModoApoderado } from '../../dominio/matricula.types.js';

const MODOS_APODERADO: ModoApoderado[] = ['CREAR', 'EXISTENTE'];

/** Solo valida el campo cuando el administrador crea un apoderado nuevo */
const alCrearApoderado = (dto: RegistrarEstudianteAdminDto) => dto.modoApoderado === 'CREAR';

/** Un campo opcional que el formulario envía vacío se trata como no informado */
const tieneValor = (_dto: unknown, valor: unknown) =>
  valor !== undefined && valor !== null && valor !== '';

/**
 * @description Registro de un estudiante nuevo desde el panel del administrador. Con el modo
 * CREAR se exigen los datos del apoderado nuevo; con EXISTENTE, el identificador del apoderado.
 */
export class RegistrarEstudianteAdminDto implements DatosRegistroEstudianteAdmin {
  @ApiProperty({ example: '76543210' })
  @Matches(/^\d{8}$/, { message: 'El DNI del estudiante debe tener 8 dígitos numéricos' })
  dniEstudiante: string;

  @ApiProperty({ example: 'Lucas Gabriel' })
  @IsString({ message: 'Los nombres del estudiante deben ser texto' })
  @IsNotEmpty({ message: 'Los nombres del estudiante son obligatorios' })
  @MaxLength(100, { message: 'Los nombres del estudiante no deben superar los 100 caracteres' })
  nombresEstudiante: string;

  @ApiProperty({ example: 'Navarro' })
  @IsString({ message: 'El apellido paterno del estudiante debe ser texto' })
  @IsNotEmpty({ message: 'El apellido paterno del estudiante es obligatorio' })
  @MaxLength(100, { message: 'El apellido paterno no debe superar los 100 caracteres' })
  apellidoPaternoEstudiante: string;

  @ApiPropertyOptional({ example: 'Quispe' })
  @ValidateIf(tieneValor)
  @IsString({ message: 'El apellido materno del estudiante debe ser texto' })
  @MaxLength(100, { message: 'El apellido materno no debe superar los 100 caracteres' })
  apellidoMaternoEstudiante?: string;

  @ApiProperty({ example: '2012-05-12' })
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento del estudiante debe ser una fecha válida' })
  fechaNacimientoEstudiante: Date;

  @ApiPropertyOptional({ enum: GENEROS })
  @ValidateIf(tieneValor)
  @IsIn(GENEROS, { message: 'El género debe ser Femenino o Masculino' })
  generoEstudiante?: string;

  @ApiProperty({ description: 'Grado al que ingresa (UUID)' })
  @IsUUID('4', { message: 'Seleccione el grado del estudiante' })
  gradoId: string;

  @ApiProperty({ description: 'Año escolar de la matrícula (UUID)' })
  @IsUUID('4', { message: 'Seleccione el año escolar de la matrícula' })
  anioEscolarId: string;

  @ApiProperty({ enum: parentesco, description: 'Parentesco del apoderado con el estudiante' })
  @IsEnum(parentesco, { message: 'Seleccione el parentesco del apoderado' })
  parentesco: parentesco;

  @ApiProperty({ enum: MODOS_APODERADO })
  @IsIn(MODOS_APODERADO, { message: 'Indique si se crea un apoderado o se vincula uno existente' })
  modoApoderado: ModoApoderado;

  @ApiPropertyOptional({ description: 'Apoderado existente (UUID), solo con el modo EXISTENTE' })
  @ValidateIf((dto: RegistrarEstudianteAdminDto) => dto.modoApoderado === 'EXISTENTE')
  @IsUUID('4', { message: 'Seleccione el apoderado existente' })
  apoderadoId?: string;

  @ApiPropertyOptional({ example: '45678912' })
  @ValidateIf(alCrearApoderado)
  @Matches(/^\d{8}$/, { message: 'El DNI del apoderado debe tener 8 dígitos numéricos' })
  dniApoderado?: string;

  @ApiPropertyOptional({ example: 'María Elena' })
  @ValidateIf(alCrearApoderado)
  @IsString({ message: 'Los nombres del apoderado deben ser texto' })
  @IsNotEmpty({ message: 'Los nombres del apoderado son obligatorios' })
  @MaxLength(100, { message: 'Los nombres del apoderado no deben superar los 100 caracteres' })
  nombresApoderado?: string;

  @ApiPropertyOptional({ example: 'Quispe' })
  @ValidateIf(alCrearApoderado)
  @IsString({ message: 'El apellido paterno del apoderado debe ser texto' })
  @IsNotEmpty({ message: 'El apellido paterno del apoderado es obligatorio' })
  @MaxLength(100, { message: 'El apellido paterno no debe superar los 100 caracteres' })
  apellidoPaternoApoderado?: string;

  @ApiPropertyOptional({ example: 'Ramos' })
  @ValidateIf(tieneValor)
  @IsString({ message: 'El apellido materno del apoderado debe ser texto' })
  @MaxLength(100, { message: 'El apellido materno no debe superar los 100 caracteres' })
  apellidoMaternoApoderado?: string;

  @ApiPropertyOptional({ example: '1985-03-20' })
  @ValidateIf(alCrearApoderado)
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento del apoderado debe ser una fecha válida' })
  fechaNacimientoApoderado?: Date;

  @ApiPropertyOptional({ example: 'maria.quispe@correo.com' })
  @ValidateIf(alCrearApoderado)
  @IsEmail({}, { message: 'El correo de acceso del apoderado no es válido' })
  @MaxLength(150, { message: 'El correo no debe superar los 150 caracteres' })
  correoApoderado?: string;

  @ApiPropertyOptional({ example: '987654321' })
  @ValidateIf(tieneValor)
  @IsString({ message: 'El teléfono del apoderado debe ser texto' })
  @MaxLength(20, { message: 'El teléfono no debe superar los 20 caracteres' })
  telefonoApoderado?: string;
}
