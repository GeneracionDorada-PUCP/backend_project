import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Rol } from '../../../../common/constants/roles.constants.js';

/**
 * Roles que este flujo puede crear. Director y Administrador se dan por la gestión de roles y el alta
 * de personal administrativo, Tutor por la tutoría y Estudiante por la matrícula.
 */
const ROLES_DE_CREDENCIALES = [Rol.DOCENTE, Rol.APODERADO] as const;

/**
 * @description DTO para la generación de credenciales temporales de un docente o un apoderado
 */
export class GenerarCredencialesPersonaDto {
  @ApiProperty({
    description: 'Identificador único de la persona registrada (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty({ message: 'El ID de la persona es obligatorio' })
  @IsUUID('4', { message: 'El ID de la persona debe ser un UUID v4 válido' })
  personaId: string;

  @ApiProperty({
    description: 'Correo electrónico de acceso institucional de la persona',
    example: 'docente.garcia@colegio.edu.pe',
  })
  @IsNotEmpty({ message: 'El correo de acceso es obligatorio' })
  @IsEmail({}, { message: 'El correo de acceso debe ser un email válido' })
  correoAcceso: string;

  @ApiProperty({
    description: 'Rol que se le asignará en la cuenta de usuario',
    enum: ROLES_DE_CREDENCIALES,
    example: Rol.DOCENTE,
  })
  @IsNotEmpty({ message: 'El rol es obligatorio' })
  @IsIn(ROLES_DE_CREDENCIALES, { message: 'El rol especificado no es válido' })
  rol: (typeof ROLES_DE_CREDENCIALES)[number];

  @ApiProperty({
    description: 'Nombre completo para personalizar el correo de bienvenida',
    example: 'Prof. Carlos García',
    required: false,
  })
  @IsOptional()
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  nombrePersona?: string;
}
