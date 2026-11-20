import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { estado_cuenta, parentesco } from '@prisma/client';
import { PersonaApoderadoEntity } from './persona-apoderado.entity.js';
import { EstudianteVinculadoEntity } from './estudiante-vinculado.entity.js';
import { EstadoPersona, estadoDeCuenta } from '../../dominio/estado-persona.js';

export interface PrismaApoderadoRecord {
  id: string;
  fecha_creacion: Date;
  fecha_modificacion: Date;
  fecha_eliminacion: Date | null;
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
    /** Solo el estado: la fila completa de la cuenta trae datos sensibles como el hash de la contraseña. */
    cuenta_usuario?: { estado: estado_cuenta } | null;
  };
  estudiante_apoderado?: Array<{
    parentesco: parentesco;
    es_principal: boolean;
    estudiante: {
      id: string;
      codigo_estudiante: string;
      persona?: {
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
      };
    };
  }>;
}

/**
 * @description Entidad de salida para el recurso Apoderado con su persona y estudiantes vinculados
 */
export class ApoderadoEntity {
  @ApiProperty({ description: 'Identificador único del apoderado (UUID)' })
  id: string;

  @ApiProperty({ description: 'Indica si el apoderado se encuentra activo en el sistema' })
  activo: boolean;

  @ApiProperty({ description: 'Fecha de creación del registro' })
  fechaCreacion: Date;

  @ApiProperty({ description: 'Fecha de última modificación del registro' })
  fechaModificacion: Date;

  @ApiPropertyOptional({ description: 'Fecha de eliminación lógica', nullable: true })
  fechaEliminacion?: Date | null;

  @ApiProperty({
    description: 'Datos personales del apoderado',
    type: PersonaApoderadoEntity,
  })
  persona: PersonaApoderadoEntity;

  @ApiPropertyOptional({
    description:
      'Estado que se muestra del apoderado, según su cuenta de acceso (null si no tiene cuenta); solo viene cuando la consulta carga la cuenta y quien consulta es Director o Administrador',
    enum: EstadoPersona,
    enumName: 'EstadoPersona',
    nullable: true,
  })
  estado?: EstadoPersona | null;

  @ApiPropertyOptional({
    description: 'Lista de estudiantes vinculados al apoderado',
    type: [EstudianteVinculadoEntity],
  })
  estudiantes?: EstudianteVinculadoEntity[];

  constructor(partial?: Partial<ApoderadoEntity>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }

  /**
   * Mapea un registro devuelto por Prisma a la entidad ApoderadoEntity
   */
  static fromPrisma(record: PrismaApoderadoRecord): ApoderadoEntity {
    const estudiantes = (record.estudiante_apoderado ?? []).map((rel) => {
      const est = rel.estudiante;
      return {
        id: est.id,
        codigoEstudiante: est.codigo_estudiante,
        parentesco: rel.parentesco,
        esPrincipal: rel.es_principal,
        persona: est.persona
          ? {
              id: est.persona.id,
              nombres: est.persona.nombres,
              apellidoPaterno: est.persona.apellido_paterno,
              apellidoMaterno: est.persona.apellido_materno,
              dni: est.persona.dni,
              fechaNacimiento: est.persona.fecha_nacimiento ?? null,
              genero: est.persona.genero ?? null,
              direccion: est.persona.direccion ?? null,
              telefono: est.persona.telefono ?? null,
              correo: est.persona.correo ?? null,
            }
          : undefined,
      };
    });

    return new ApoderadoEntity({
      id: record.id,
      activo: record.fecha_eliminacion === null,
      fechaCreacion: record.fecha_creacion,
      fechaModificacion: record.fecha_modificacion,
      fechaEliminacion: record.fecha_eliminacion,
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
      estudiantes,
      // `undefined` (relación no incluida) no aporta nada; `null` (sin cuenta) aporta `estado: null`.
      ...(record.persona.cuenta_usuario === undefined
        ? {}
        : { estado: estadoDeCuenta(record.persona.cuenta_usuario?.estado) }),
    });
  }
}
