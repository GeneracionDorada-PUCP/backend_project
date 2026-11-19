import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { estado_cuenta } from '@prisma/client';
import { PersonaDocenteEntity } from './persona-docente.entity.js';
import { ComponenteCurricularDocenteEntity } from './componente-curricular-docente.entity.js';
import { EstadoPersona, estadoDeDocente } from '../../dominio/estado-persona.js';

export interface PrismaDocenteInput {
  id: string;
  codigo_docente: string;
  fecha_ingreso: Date;
  activo: boolean;
  persona: {
    id: string;
    nombres: string;
    apellido_paterno: string;
    apellido_materno: string | null;
    dni: string;
    fecha_nacimiento?: Date | null;
    genero?: string | null;
    direccion?: string | null;
    telefono?: string | null;
    correo?: string | null;
    cuenta_usuario?: {
      estado: estado_cuenta;
      cuenta_rol: Array<{ rol: { nombre: string } }>;
    } | null;
  };
  docente_componente?: Array<{
    componente_curricular: {
      id: string;
      nombre: string;
      codigo: string;
    };
  }>;
}

/**
 * Obtiene los nombres de rol y el estado que se muestra cuando la consulta cargó la cuenta.
 * `undefined` (relación no incluida) no aporta nada; `null` (sin cuenta) aporta `roles: []` y el estado
 * del propio perfil.
 */
function datosDeCuenta(
  cuenta: NonNullable<PrismaDocenteInput['persona']['cuenta_usuario']> | null | undefined,
  activo: boolean,
): { roles?: string[]; estado?: EstadoPersona | null } {
  if (cuenta === undefined) {
    return {};
  }
  return {
    roles: (cuenta?.cuenta_rol ?? []).map((cr) => cr.rol.nombre),
    estado: estadoDeDocente(activo, cuenta?.estado),
  };
}

/**
 * @description Entidad de respuesta que expone la información completa de un docente
 */
export class DocenteEntity {
  @ApiProperty({ description: 'Identificador único del docente (UUID)' })
  id: string;

  @ApiProperty({ description: 'Código institucional del docente' })
  codigoDocente: string;

  @ApiProperty({ description: 'Fecha de ingreso a la institución educativa' })
  fechaIngreso: Date;

  @ApiProperty({ description: 'Indica si el docente se encuentra activo' })
  activo: boolean;

  @ApiProperty({
    description: 'Datos personales del docente',
    type: PersonaDocenteEntity,
  })
  persona: PersonaDocenteEntity;

  @ApiProperty({
    description: 'Especialidades / Componentes curriculares asignados al docente',
    type: [ComponenteCurricularDocenteEntity],
  })
  componentesCurriculares: ComponenteCurricularDocenteEntity[];

  @ApiPropertyOptional({
    description:
      'Nombres de los roles de la cuenta del docente (vacío si no tiene cuenta); solo viene cuando la consulta carga la cuenta y quien consulta es Administrador',
    type: [String],
  })
  roles?: string[];

  @ApiPropertyOptional({
    description:
      'Estado que se muestra del docente: Bloqueado si su cuenta lo está; si no, Inactivo si su perfil lo está; si no, Pendiente o Activo según su cuenta. Solo viene cuando la consulta carga la cuenta y quien consulta es Director o Administrador',
    enum: EstadoPersona,
    enumName: 'EstadoPersona',
    nullable: true,
  })
  estado?: EstadoPersona | null;

  constructor(partial?: Partial<DocenteEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro devuelto por Prisma con sus relaciones a una instancia de DocenteEntity
   * @param record Registro de docente con persona y docente_componente incluidos
   * @returns Instancia de DocenteEntity tipada
   */
  static fromPrisma(record: PrismaDocenteInput): DocenteEntity {
    const componentes: ComponenteCurricularDocenteEntity[] = (record.docente_componente ?? []).map(
      (rel) => ({
        id: rel.componente_curricular.id,
        nombre: rel.componente_curricular.nombre,
        codigo: rel.componente_curricular.codigo,
      }),
    );

    return new DocenteEntity({
      id: record.id,
      codigoDocente: record.codigo_docente,
      fechaIngreso: record.fecha_ingreso,
      activo: record.activo,
      persona: {
        id: record.persona.id,
        nombres: record.persona.nombres,
        apellidoPaterno: record.persona.apellido_paterno,
        apellidoMaterno: record.persona.apellido_materno,
        dni: record.persona.dni,
        fechaNacimiento: record.persona.fecha_nacimiento ?? null,
        genero: record.persona.genero ?? null,
        direccion: record.persona.direccion ?? null,
        telefono: record.persona.telefono ?? null,
        correo: record.persona.correo ?? null,
      },
      componentesCurriculares: componentes,
      ...datosDeCuenta(record.persona.cuenta_usuario, record.activo),
    });
  }
}
