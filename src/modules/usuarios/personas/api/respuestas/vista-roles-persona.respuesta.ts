import { ApiProperty } from '@nestjs/swagger';
import { estado_cuenta } from '@prisma/client';
import { Rol, type RolTipo } from '../../../../../common/constants/roles.constants.js';
import {
  CodigoAdvertencia,
  MotivoRechazo,
  type PerfilGestionado,
} from '../../dominio/tipos/roles.types.js';

const ROLES_DEL_SISTEMA: readonly RolTipo[] = Object.values(Rol);
const PERFILES_GESTIONADOS: readonly PerfilGestionado[] = [Rol.DOCENTE, Rol.APODERADO];

/**
 * @description Estado de un rol en la ventana de gestión: si está marcado, si la cuenta tiene su perfil
 * vigente, si se puede cambiar y por qué no.
 */
export class OpcionRolRespuesta {
  @ApiProperty({ description: 'Rol', enum: ROLES_DEL_SISTEMA, example: Rol.DOCENTE })
  rol: RolTipo;

  @ApiProperty({ description: 'La cuenta tiene el rol' })
  marcado: boolean;

  @ApiProperty({
    description:
      'La persona tiene el perfil que lleva el rol (docente o apoderado) y está vigente; false si nunca lo tuvo o fue dado de baja, y siempre false en los roles sin perfil',
  })
  tienePerfil: boolean;

  @ApiProperty({ description: 'El rol se puede asignar o quitar desde esta ventana' })
  editable: boolean;

  @ApiProperty({
    description: 'Motivo por el que no se puede cambiar; null si se puede',
    enum: MotivoRechazo,
    enumName: 'MotivoRechazo',
    nullable: true,
  })
  motivo: MotivoRechazo | null;

  @ApiProperty({
    description:
      'Lo que bloquea el cambio cuando el motivo es un conteo (clases asignadas o estudiantes que solo tienen a este apoderado); null en los demás casos',
    nullable: true,
    type: Number,
    example: 3,
  })
  cantidad: number | null;
}

/**
 * @description Roles de una persona y la situación de cada uno para la ventana de gestión.
 */
export class VistaRolesPersonaRespuesta {
  @ApiProperty({ description: 'Identificador de la persona (UUID)' })
  personaId: string;

  @ApiProperty({ description: 'Nombre completo de la persona', example: 'Ana Quispe Rojas' })
  nombre: string;

  @ApiProperty({ description: 'La persona tiene cuenta de acceso' })
  tieneCuenta: boolean;

  @ApiProperty({ description: 'Correo de acceso; null sin cuenta', nullable: true, type: String })
  correoAcceso: string | null;

  @ApiProperty({
    description: 'Estado de la cuenta; null sin cuenta',
    enum: estado_cuenta,
    enumName: 'estado_cuenta',
    nullable: true,
  })
  estadoCuenta: estado_cuenta | null;

  @ApiProperty({ description: 'Roles que tiene la cuenta', enum: ROLES_DEL_SISTEMA, isArray: true })
  roles: RolTipo[];

  @ApiProperty({
    description:
      'Los cuatro roles gestionables (Director, Administrador, Docente y Apoderado) con su situación',
    type: () => [OpcionRolRespuesta],
  })
  opciones: OpcionRolRespuesta[];

  @ApiProperty({
    description: 'Directores activos sin contar a esta persona, para avisar antes de guardar',
    example: 1,
  })
  directoresActivosOtros: number;

  @ApiProperty({
    description:
      'Ids de los cursos del perfil de docente dado de baja, para pre-marcarlos al reactivarlo; vacío si no hay',
    type: String,
    isArray: true,
  })
  cursosAnteriores: string[];
}

/**
 * @description Roles que quedaron tras el cambio, los avisos que no impidieron guardarlo y los perfiles
 * que se activaron (crearon o reactivaron) o se dieron de baja.
 */
export class ResultadoFijarRolesRespuesta {
  @ApiProperty({
    description: 'Roles de la cuenta tras el cambio',
    enum: ROLES_DEL_SISTEMA,
    isArray: true,
  })
  roles: RolTipo[];

  @ApiProperty({
    description: 'Avisos que no impidieron guardar',
    enum: CodigoAdvertencia,
    enumName: 'CodigoAdvertencia',
    isArray: true,
  })
  advertencias: CodigoAdvertencia[];

  @ApiProperty({
    description: 'Perfiles que se crearon o reactivaron con el cambio',
    enum: PERFILES_GESTIONADOS,
    isArray: true,
  })
  perfilesActivados: PerfilGestionado[];

  @ApiProperty({
    description:
      'Perfiles que se dieron de baja con el cambio (baja lógica, el historial se conserva)',
    enum: PERFILES_GESTIONADOS,
    isArray: true,
  })
  perfilesDadosDeBaja: PerfilGestionado[];
}
