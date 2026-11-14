import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { DatosActualizacionPerfil } from '../../dominio/persona.types.js';

/**
 * Normaliza cadenas de entrada: recorta espacios laterales y convierte cadenas vacías en null
 * para permitir limpiar campos opcionales de contacto.
 */
function normalizarTextoOpcional({ value }: { value: unknown }): unknown {
  if (typeof value === 'string') {
    const limpio = value.trim();
    return limpio.length === 0 ? null : limpio;
  }
  return value;
}

/**
 * @description DTO para actualizar únicamente los datos de contacto del perfil propio (TR-H17).
 * Los datos de identidad (nombres, apellidos, DNI, fecha de nacimiento, género) y los datos de
 * cuenta (correoAcceso, roles) no están declarados aquí, por lo que el ValidationPipe global
 * (whitelist + forbidNonWhitelisted) rechaza cualquier intento de modificarlos.
 */
export class UpdatePerfilDto implements DatosActualizacionPerfil {
  @ApiPropertyOptional({
    description: 'Teléfono de contacto personal (7 a 20 caracteres numéricos o de formato telefónico)',
    example: '987654321',
    nullable: true,
  })
  @IsOptional()
  @Transform(normalizarTextoOpcional)
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  @MaxLength(20, { message: 'El teléfono no puede superar los 20 caracteres' })
  @Matches(/^[0-9+\-\s()]{7,20}$/, {
    message:
      'El teléfono debe contener entre 7 y 20 caracteres válidos (dígitos, espacios, +, - o paréntesis)',
  })
  telefono?: string | null;

  @ApiPropertyOptional({
    description: 'Correo electrónico de contacto personal',
    example: 'carlos.personal@correo.com',
    nullable: true,
  })
  @IsOptional()
  @Transform(normalizarTextoOpcional)
  @IsString({ message: 'El correo electrónico debe ser una cadena de texto' })
  @IsEmail({}, { message: 'El correo electrónico de contacto no tiene un formato válido' })
  @MaxLength(150, {
    message: 'El correo electrónico no puede superar los 150 caracteres',
  })
  correo?: string | null;

  @ApiPropertyOptional({
    description: 'Dirección domiciliaria de contacto',
    example: 'Av. Los Próceres 450, Surco',
    nullable: true,
  })
  @IsOptional()
  @Transform(normalizarTextoOpcional)
  @IsString({ message: 'La dirección debe ser una cadena de texto' })
  @MaxLength(200, { message: 'La dirección no puede superar los 200 caracteres' })
  direccion?: string | null;
}

