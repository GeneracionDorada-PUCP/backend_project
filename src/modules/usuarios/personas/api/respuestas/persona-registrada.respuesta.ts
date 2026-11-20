import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { CodigoAdvertencia, type PerfilGestionado } from '../../dominio/tipos/roles.types.js';

/**
 * @description Identificadores de la persona y la cuenta creadas, los avisos que no impidieron
 * el alta y los perfiles creados.
 */
export class PersonaRegistradaRespuesta {
  @ApiProperty({ description: 'Identificador de la persona creada (UUID)' })
  personaId: string;

  @ApiProperty({ description: 'Identificador de la cuenta creada, en estado PENDIENTE (UUID)' })
  cuentaId: string;

  @ApiProperty({
    description: 'Correo al que se enviaron las credenciales',
    example: 'ana@colegio.edu.pe',
  })
  correoAcceso: string;

  @ApiProperty({
    description: 'Avisos que no impidieron el registro',
    enum: CodigoAdvertencia,
    enumName: 'CodigoAdvertencia',
    isArray: true,
  })
  advertencias: CodigoAdvertencia[];

  @ApiProperty({
    description: 'Perfiles que se crearon junto con los roles',
    enum: [Rol.DOCENTE, Rol.APODERADO],
    isArray: true,
  })
  perfilesActivados: PerfilGestionado[];

  @ApiPropertyOptional({
    description:
      'Estudiantes creados y enlazados al apoderado; solo viene si se indicaron estudiantes a cargo',
    example: { estudiantesCreados: 1, estudiantesVinculados: 1 },
  })
  vinculos?: { estudiantesCreados: number; estudiantesVinculados: number };
}
