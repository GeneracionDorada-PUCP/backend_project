import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsIn, IsOptional, IsUUID } from 'class-validator';
import { Rol, type RolTipo } from '../../../../../common/constants/roles.constants.js';

const ROLES_VALIDOS: readonly RolTipo[] = Object.values(Rol);

/**
 * @description Cuerpo de «fijar roles»: el conjunto de roles que debe quedar en la cuenta y, si se crea o
 * reactiva el perfil de docente, los cursos que podrá enseñar. Acepta el arreglo vacío de roles porque que
 * la cuenta no quede sin roles lo decide el dominio (422 `SIN_ROLES`).
 */
export class FijarRolesDto {
  @ApiProperty({
    description:
      'Roles que debe tener la cuenta, sin repetidos; Tutor y Estudiante no se gestionan aquí',
    enum: ROLES_VALIDOS,
    isArray: true,
    example: [Rol.DOCENTE, Rol.DIRECTOR],
  })
  @IsArray({ message: 'roles debe ser un arreglo' })
  @ArrayUnique({ message: 'roles no debe tener elementos repetidos' })
  @IsIn(ROLES_VALIDOS, { each: true, message: 'Cada rol debe ser un nombre de rol del sistema' })
  roles: RolTipo[];

  @ApiPropertyOptional({
    description:
      'Cursos (componentes curriculares) que podrá enseñar el docente, sin repetidos; solo se usan si se crea o reactiva su perfil de docente',
    type: String,
    isArray: true,
    format: 'uuid',
  })
  @IsOptional()
  @IsArray({ message: 'cursosIds debe ser un arreglo' })
  @ArrayUnique({ message: 'cursosIds no debe tener elementos repetidos' })
  @IsUUID('all', { each: true, message: 'Cada curso debe ser un identificador UUID válido' })
  cursosIds?: string[];
}
