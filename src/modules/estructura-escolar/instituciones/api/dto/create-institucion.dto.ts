import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, MaxLength, IsEmail } from 'class-validator';
import { DatosRegistroInstitucion } from '../../dominio/institucion.types.js';

export class CreateInstitucionDto implements DatosRegistroInstitucion {
  @ApiProperty({
    description: 'Nombre de la institución educativa',
    example: 'I.E. Sagrado Corazón de Jesús',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiProperty({
    description: 'Código modular único de la institución',
    example: '1234567',
    maxLength: 20,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  codigoModular: string;

  @ApiPropertyOptional({
    description: 'Dirección física de la institución',
    example: 'Av. Las Palmeras 123, Los Olivos',
    maxLength: 200,
  })
  @IsString()
  @IsOptional()
  @MaxLength(200)
  direccion?: string;

  @ApiPropertyOptional({
    description: 'Teléfono de contacto de la institución',
    example: '014859632',
    maxLength: 20,
  })
  @IsString()
  @IsOptional()
  @MaxLength(20)
  telefono?: string;

  @ApiPropertyOptional({
    description: 'Correo electrónico institucional',
    example: 'contacto@colegio.edu.pe',
    maxLength: 150,
  })
  @IsString()
  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  correo?: string;
}
