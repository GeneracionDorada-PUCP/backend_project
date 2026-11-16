import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Rol } from '../../../../../common/constants/roles.constants.js';

const ROLES_ADMINISTRATIVOS = [Rol.DIRECTOR, Rol.ADMINISTRADOR] as const;

/** Un texto vacío en la consulta equivale a no enviar el parámetro. */
const vacioComoAusente = ({ value }: { value: unknown }): unknown =>
  value === '' ? undefined : value;

/** Recorta la búsqueda y trata el texto en blanco como ausente. */
const recortarBusqueda = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

/**
 * @description Filtros del listado de administrativos: texto libre y uno de los dos roles del listado.
 */
export class FiltroAdministrativosDto {
  @ApiPropertyOptional({
    description: 'Texto que debe contener el nombre, un apellido, el DNI o el correo de acceso',
    maxLength: 100,
    example: 'quispe',
  })
  @IsOptional()
  @Transform(recortarBusqueda)
  @IsString({ message: 'busqueda debe ser un texto' })
  @MaxLength(100, { message: 'busqueda admite como máximo 100 caracteres' })
  busqueda?: string;

  @ApiPropertyOptional({ description: 'Solo cuentas con este rol', enum: ROLES_ADMINISTRATIVOS })
  @IsOptional()
  @Transform(vacioComoAusente)
  @IsIn(ROLES_ADMINISTRATIVOS, { message: 'rol debe ser Director o Administrador' })
  rol?: 'Director' | 'Administrador';
}
