import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { fechaEnLima } from '../../../../../common/fechas/fecha-en-lima.js';
import {
  IsDate,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxDate,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/** Recorta los textos; un texto en blanco queda vacío y lo rechaza `@IsNotEmpty` en los campos obligatorios. */
function recortar({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** Recorta los textos opcionales y convierte uno en blanco en `null`, que borra el dato. */
function recortarOBorrar({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() || null : value;
}

/** Un campo obligatorio de la persona se valida solo si llega, pero `null` cuenta como llegado y falla. */
function estaPresente(_objeto: unknown, valor: unknown): boolean {
  return valor !== undefined;
}

/** Último día de nacimiento admitido: ayer en hora de Lima, a medianoche UTC como llegan las fechas AAAA-MM-DD. */
function ayerEnLima(): Date {
  return new Date(Date.parse(fechaEnLima(new Date())) - 24 * 60 * 60 * 1000);
}

/**
 * @description Cuerpo de la edición de los datos personales de una persona sin perfil. Todos los campos
 * son opcionales: solo se escriben los que llegan. Los límites de longitud son los de las columnas.
 * El DNI se puede corregir (8 dígitos) y el correo de acceso también: cambia el usuario con el que la
 * persona inicia sesión y su correo de contacto a la vez. Que ninguno lo tenga otra persona o cuenta lo
 * comprueba el servicio.
 */
export class ActualizarPersonaDto {
  @ApiPropertyOptional({ example: 'Ana María', maxLength: 100 })
  @ValidateIf(estaPresente)
  @Transform(recortar)
  @IsString({ message: 'Los nombres deben ser una cadena de texto' })
  @IsNotEmpty({ message: 'Los nombres no pueden quedar vacíos' })
  @MaxLength(100, { message: 'Los nombres admiten como máximo 100 caracteres' })
  nombres?: string;

  @ApiPropertyOptional({ example: 'Quispe', maxLength: 100 })
  @ValidateIf(estaPresente)
  @Transform(recortar)
  @IsString({ message: 'El apellido paterno debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El apellido paterno no puede quedar vacío' })
  @MaxLength(100, { message: 'El apellido paterno admite como máximo 100 caracteres' })
  apellidoPaterno?: string;

  @ApiPropertyOptional({
    description: 'Un texto en blanco borra el dato',
    example: 'Rojas',
    maxLength: 100,
    nullable: true,
  })
  @IsOptional()
  @Transform(recortarOBorrar)
  @IsString({ message: 'El apellido materno debe ser una cadena de texto' })
  @MaxLength(100, { message: 'El apellido materno admite como máximo 100 caracteres' })
  apellidoMaterno?: string | null;

  @ApiPropertyOptional({
    description: 'Fecha de nacimiento (AAAA-MM-DD), anterior a hoy',
    example: '1985-05-12',
  })
  @ValidateIf(estaPresente)
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento debe ser una fecha válida' })
  @MaxDate(ayerEnLima, { message: 'La fecha de nacimiento debe ser anterior a hoy' })
  fechaNacimiento?: Date;

  @ApiPropertyOptional({ example: 'Femenino', maxLength: 20 })
  @ValidateIf(estaPresente)
  @Transform(recortar)
  @IsString({ message: 'El género debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El género no puede quedar vacío' })
  @MaxLength(20, { message: 'El género admite como máximo 20 caracteres' })
  genero?: string;

  @ApiPropertyOptional({
    description: 'Un texto en blanco borra el dato',
    example: '987654321',
    maxLength: 20,
    nullable: true,
  })
  @IsOptional()
  @Transform(recortarOBorrar)
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  @MaxLength(20, { message: 'El teléfono admite como máximo 20 caracteres' })
  telefono?: string | null;

  @ApiPropertyOptional({
    description: 'Un texto en blanco borra el dato',
    example: 'Av. Universitaria 1801, San Miguel',
    maxLength: 200,
    nullable: true,
  })
  @IsOptional()
  @Transform(recortarOBorrar)
  @IsString({ message: 'La dirección debe ser una cadena de texto' })
  @MaxLength(200, { message: 'La dirección admite como máximo 200 caracteres' })
  direccion?: string | null;

  @ApiPropertyOptional({ example: '12345678', description: 'Exactamente 8 dígitos' })
  @ValidateIf(estaPresente)
  @Transform(recortar)
  @IsString({ message: 'El DNI debe ser una cadena de texto' })
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener exactamente 8 dígitos' })
  dni?: string;

  @ApiPropertyOptional({
    example: 'ana@colegio.edu.pe',
    maxLength: 150,
    description:
      'Nuevo correo de acceso; cambia el usuario con el que la persona inicia sesión y su correo de contacto',
  })
  @ValidateIf(estaPresente)
  @Transform(recortar)
  @IsEmail({}, { message: 'El correo de acceso no tiene un formato válido' })
  @MaxLength(150, { message: 'El correo de acceso admite como máximo 150 caracteres' })
  correoAcceso?: string;
}
