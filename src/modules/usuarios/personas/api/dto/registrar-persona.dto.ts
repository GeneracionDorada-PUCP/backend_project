import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsDate,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import type { RolRegistrable } from '../../aplicacion/registrar-persona.service.js';
import { VinculoConEstudianteDto } from '../../../vinculos/api/dto/vinculos.dto.js';

/** Máximo de estudiantes que se pueden enlazar a un apoderado en una sola alta. */
const MAXIMO_ESTUDIANTES_A_CARGO = 10;

/** Roles con los que se puede dar de alta una persona; Tutor y Estudiante se asignan por otras vías. */
const ROLES_REGISTRABLES = [Rol.DIRECTOR, Rol.ADMINISTRADOR, Rol.DOCENTE, Rol.APODERADO] as const;

/**
 * @description Cuerpo del alta unificada de una persona: datos personales, correo de acceso, de uno a
 * cuatro roles entre Director, Administrador, Docente y Apoderado y, si es docente, los cursos que
 * podrá enseñar. Los límites de longitud son los de las columnas.
 */
export class RegistrarPersonaDto {
  @ApiProperty({ example: 'Ana María', maxLength: 100 })
  @IsString({ message: 'Los nombres deben ser una cadena de texto' })
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  @MaxLength(100, { message: 'Los nombres admiten como máximo 100 caracteres' })
  nombres: string;

  @ApiProperty({ example: 'Quispe', maxLength: 100 })
  @IsString({ message: 'El apellido paterno debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El apellido paterno es obligatorio' })
  @MaxLength(100, { message: 'El apellido paterno admite como máximo 100 caracteres' })
  apellidoPaterno: string;

  @ApiPropertyOptional({ example: 'Rojas', maxLength: 100 })
  @IsOptional()
  @IsString({ message: 'El apellido materno debe ser una cadena de texto' })
  @MaxLength(100, { message: 'El apellido materno admite como máximo 100 caracteres' })
  apellidoMaterno?: string;

  @ApiProperty({ description: 'Documento Nacional de Identidad (8 dígitos)', example: '12345678' })
  @IsString({ message: 'El DNI debe ser una cadena de texto' })
  @Matches(/^\d{8}$/, { message: 'El DNI debe contener exactamente 8 dígitos' })
  dni: string;

  @ApiProperty({ description: 'Fecha de nacimiento (AAAA-MM-DD)', example: '1985-05-12' })
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento debe ser una fecha válida' })
  fechaNacimiento: Date;

  @ApiProperty({ example: 'Femenino', maxLength: 20 })
  @IsString({ message: 'El género debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El género es obligatorio' })
  @MaxLength(20, { message: 'El género admite como máximo 20 caracteres' })
  genero: string;

  @ApiPropertyOptional({ example: '987654321', maxLength: 20 })
  @IsOptional()
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  @MaxLength(20, { message: 'El teléfono admite como máximo 20 caracteres' })
  telefono?: string;

  @ApiPropertyOptional({ example: 'Av. Universitaria 1801, San Miguel', maxLength: 200 })
  @IsOptional()
  @IsString({ message: 'La dirección debe ser una cadena de texto' })
  @MaxLength(200, { message: 'La dirección admite como máximo 200 caracteres' })
  direccion?: string;

  @ApiProperty({
    description: 'Correo de acceso al sistema; también se guarda como correo de la persona',
    example: 'ana@colegio.edu.pe',
    maxLength: 150,
  })
  @IsEmail({}, { message: 'El correo de acceso no tiene un formato válido' })
  @MaxLength(150, { message: 'El correo de acceso admite como máximo 150 caracteres' })
  correoAcceso: string;

  @ApiProperty({
    description:
      'De uno a cuatro roles, sin repetidos: Director, Administrador, Docente y/o Apoderado',
    enum: ROLES_REGISTRABLES,
    isArray: true,
    example: [Rol.DOCENTE],
  })
  @IsArray({ message: 'roles debe ser un arreglo' })
  @ArrayNotEmpty({ message: 'Debe indicar al menos un rol' })
  @ArrayMaxSize(ROLES_REGISTRABLES.length, {
    message: 'Solo se admiten los roles Director, Administrador, Docente y Apoderado',
  })
  @ArrayUnique({ message: 'roles no debe tener elementos repetidos' })
  @IsIn(ROLES_REGISTRABLES, {
    each: true,
    message: 'Cada rol debe ser Director, Administrador, Docente o Apoderado',
  })
  roles: RolRegistrable[];

  @ApiPropertyOptional({
    description:
      'Cursos (componentes curriculares) que podrá enseñar el docente, sin repetidos; solo se admite si roles incluye Docente',
    type: String,
    isArray: true,
    format: 'uuid',
  })
  @IsOptional()
  @IsArray({ message: 'cursosIds debe ser un arreglo' })
  @ArrayUnique({ message: 'cursosIds no debe tener elementos repetidos' })
  @IsUUID('all', { each: true, message: 'Cada curso debe ser un identificador UUID válido' })
  cursosIds?: string[];

  @ApiPropertyOptional({
    description:
      'Estudiantes a cargo del apoderado, existentes o nuevos, cada uno con su parentesco; solo se admite si roles incluye Apoderado',
    type: VinculoConEstudianteDto,
    isArray: true,
  })
  @IsOptional()
  @IsArray({ message: 'estudiantesACargo debe ser un arreglo' })
  @ArrayMaxSize(MAXIMO_ESTUDIANTES_A_CARGO, {
    message: `Se admiten como máximo ${MAXIMO_ESTUDIANTES_A_CARGO} estudiantes a cargo por alta`,
  })
  @ValidateNested({ each: true })
  @Type(() => VinculoConEstudianteDto)
  estudiantesACargo?: VinculoConEstudianteDto[];
}
