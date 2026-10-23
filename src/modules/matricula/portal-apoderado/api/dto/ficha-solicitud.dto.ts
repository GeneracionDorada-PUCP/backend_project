import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { parentesco } from '@prisma/client';
import type {
  ContactoEmergencia,
  DatosFichaSolicitud,
} from '../../../matriculas/dominio/solicitud-matricula.js';

const PATRON_TELEFONO = /^\+?\d{6,15}$/;

/**
 * @description Contacto de emergencia del estudiante
 */
export class ContactoEmergenciaDto implements ContactoEmergencia {
  @ApiProperty({ example: 'Sofía López' })
  @IsString({ message: 'El nombre del contacto de emergencia debe ser texto' })
  @IsNotEmpty({ message: 'El nombre del contacto de emergencia es obligatorio' })
  @MaxLength(150, { message: 'El nombre del contacto no debe superar los 150 caracteres' })
  nombreCompleto: string;

  @ApiProperty({ enum: parentesco, example: parentesco.MADRE })
  @IsEnum(parentesco, { message: 'Seleccione el parentesco del contacto de emergencia' })
  parentesco: parentesco;

  @ApiProperty({ example: '41234567' })
  @Matches(/^\d{8}$/, { message: 'El DNI del contacto de emergencia debe tener 8 dígitos' })
  dni: string;

  @ApiProperty({ example: '912345678' })
  @Matches(PATRON_TELEFONO, {
    message: 'El teléfono de emergencia debe contener solo dígitos (6 a 15)',
  })
  telefono: string;
}

/**
 * @description Datos complementarios que la familia revisa y actualiza al iniciar la matrícula
 */
export class FichaSolicitudDto implements DatosFichaSolicitud {
  @ApiProperty({ example: 'Av. Las Palmeras 452, Urb. San Isidro' })
  @IsString({ message: 'El domicilio familiar debe ser texto' })
  @IsNotEmpty({ message: 'El domicilio familiar es obligatorio' })
  @MaxLength(200, { message: 'El domicilio familiar no debe superar los 200 caracteres' })
  domicilioFamiliar: string;

  @ApiProperty({ example: '987654321' })
  @Matches(PATRON_TELEFONO, {
    message: 'El teléfono de contacto debe contener solo dígitos (6 a 15)',
  })
  telefonoContacto: string;

  @ApiProperty({ type: ContactoEmergenciaDto })
  @ValidateNested()
  @Type(() => ContactoEmergenciaDto)
  contactoEmergencia: ContactoEmergenciaDto;

  @ApiPropertyOptional({ example: 162, nullable: true })
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'La talla debe ser un número con hasta 2 decimales' },
  )
  @Min(50, { message: 'La talla debe estar entre 50 y 250 cm' })
  @Max(250, { message: 'La talla debe estar entre 50 y 250 cm' })
  tallaCm: number | null;

  @ApiPropertyOptional({ example: 54.5, nullable: true })
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El peso debe ser un número con hasta 2 decimales' },
  )
  @Min(10, { message: 'El peso debe estar entre 10 y 200 kg' })
  @Max(200, { message: 'El peso debe estar entre 10 y 200 kg' })
  pesoKg: number | null;

  @ApiPropertyOptional({ example: 'O+', nullable: true })
  @IsOptional()
  @Matches(/^(A|B|AB|O)[+-]$/i, { message: 'El grupo sanguíneo no es válido (por ejemplo O+)' })
  grupoSanguineo: string | null;

  @ApiPropertyOptional({ example: 'Alérgica a la penicilina', nullable: true })
  @IsOptional()
  @IsString({ message: 'Las alergias deben ser texto' })
  @MaxLength(500, { message: 'Las alergias no deben superar los 500 caracteres' })
  alergias: string | null;

  @ApiPropertyOptional({ example: 'Ninguna', nullable: true })
  @IsOptional()
  @IsString({ message: 'Las condiciones médicas deben ser texto' })
  @MaxLength(500, { message: 'Las condiciones médicas no deben superar los 500 caracteres' })
  condicionesMedicas: string | null;

  @ApiPropertyOptional({ example: 'EsSalud', nullable: true })
  @IsOptional()
  @IsString({ message: 'El seguro médico debe ser texto' })
  @MaxLength(100, { message: 'El seguro médico no debe superar los 100 caracteres' })
  seguroMedico: string | null;

  @ApiProperty({ example: false })
  @IsBoolean({ message: 'Indique si solicita la exoneración de Educación Religiosa' })
  exoneracionReligion: boolean;

  @ApiProperty({ example: true })
  @IsBoolean({ message: 'Indique si solicita la exoneración de Educación Física' })
  exoneracionEducacionFisica: boolean;
}
