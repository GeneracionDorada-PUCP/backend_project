import { ApiProperty } from '@nestjs/swagger';
import { estado_cuenta } from '@prisma/client';
import { Rol, type RolTipo } from '../../../../../common/constants/roles.constants.js';
import { FichaPersonaRespuesta } from './ficha-persona.respuesta.js';

const ROLES_DEL_SISTEMA: readonly RolTipo[] = Object.values(Rol);

/**
 * @description Cuenta con Director o Administrador, todos sus roles y los datos personales de su ficha.
 */
export class FilaAdministrativoRespuesta extends FichaPersonaRespuesta {
  @ApiProperty({ description: 'Identificador de la cuenta (UUID)' })
  cuentaId: string;

  @ApiProperty({ example: 'ana@colegio.edu.pe' })
  correoAcceso: string;

  @ApiProperty({
    description: 'Estado de la cuenta',
    enum: estado_cuenta,
    enumName: 'estado_cuenta',
  })
  estadoCuenta: estado_cuenta;

  @ApiProperty({
    description: 'Todos los roles de la cuenta',
    enum: ROLES_DEL_SISTEMA,
    isArray: true,
  })
  roles: RolTipo[];
}

/**
 * @description Cuentas activas con cada rol; no depende de los filtros.
 */
export class ResumenAdministrativosRespuesta {
  @ApiProperty({ description: 'Cuentas activas con el rol Director', example: 1 })
  directores: number;

  @ApiProperty({ description: 'Cuentas activas con el rol Administrador', example: 2 })
  administradores: number;
}

/**
 * @description Todas las cuentas que cumplen el filtro y el resumen; el cliente pagina.
 */
export class ListaAdministrativosRespuesta {
  @ApiProperty({ type: () => [FilaAdministrativoRespuesta] })
  items: FilaAdministrativoRespuesta[];

  @ApiProperty({ type: () => ResumenAdministrativosRespuesta })
  resumen: ResumenAdministrativosRespuesta;
}
