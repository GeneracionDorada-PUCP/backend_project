import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description DTO de filtro para consultar secciones disponibles para tutoría en un año escolar
 */
export class FilterSeccionDisponibleDto {
  @ApiProperty({
    description: 'Identificador único (UUID v4) del año escolar a consultar',
    example: 'a1b2c3d4-1234-5678-9abc-def012345678',
  })
  @IsNotEmpty({ message: 'El anioEscolarId es obligatorio' })
  @IsUUID('4', { message: 'El anioEscolarId debe ser un UUID v4 válido' })
  anioEscolarId!: string;
}
