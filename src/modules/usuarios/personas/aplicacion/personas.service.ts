import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PerfilUsuarioEntity } from '../dominio/perfil-usuario.entity.js';
import { PersonaEntity } from '../dominio/persona.entity.js';
import {
  DatosActualizacionPerfil,
  FiltroPersona,
  TipoPersona,
} from '../dominio/persona.types.js';

interface RegistroPersonaConsulta {
  id: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  dni: string;
  correo: string | null;
  telefono: string | null;
  docente: {
    id: string;
    codigo_docente: string;
    activo: boolean;
  } | null;
  estudiante: {
    id: string;
    codigo_estudiante: string;
    fecha_eliminacion: Date | null;
  }[];
  apoderado: {
    id: string;
  }[];
  cuenta_usuario?: {
    id: string;
  } | null;
}

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Servicio encargado de la logica de consulta, busqueda y filtrado de personas
 */
@Injectable()
export class PersonasService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Construye el filtro de busqueda parcial insensible a mayusculas/minusculas
   * @param termino Texto a buscar en nombres, apellidos, DNI o codigos de rol
   * @returns Condicion de busqueda para Prisma o null si no se envio termino
   */
  private construirFiltroBusqueda(
    termino?: string,
  ): Prisma.personaWhereInput | null {
    if (!termino || termino.trim().length === 0) {
      return null;
    }
    const texto = termino.trim();
    return {
      OR: [
        { nombres: { contains: texto, mode: 'insensitive' } },
        { apellido_paterno: { contains: texto, mode: 'insensitive' } },
        { apellido_materno: { contains: texto, mode: 'insensitive' } },
        { dni: { contains: texto, mode: 'insensitive' } },
        {
          docente: {
            is: {
              codigo_docente: { contains: texto, mode: 'insensitive' },
            },
          },
        },
        {
          estudiante: {
            some: {
              codigo_estudiante: { contains: texto, mode: 'insensitive' },
            },
          },
        },
      ],
    };
  }

  /**
   * Construye la condicion de estado de un estudiante a partir de su borrado logico
   * @param activo true para estudiantes vigentes, false para estudiantes eliminados
   * @returns Condicion de Prisma sobre fecha_eliminacion del estudiante
   */
  private construirFiltroEstudianteActivo(
    activo: boolean,
  ): Prisma.estudianteWhereInput {
    return {
      fecha_eliminacion: activo ? null : { not: null },
    };
  }

  /**
   * Construye las condiciones de filtrado por rol y estado segun las reglas de negocio
   * @param tipo Rol de la persona (docente, estudiante, apoderado)
   * @param activo Estado activo o inactivo
   * @returns Condicion de Prisma o null si no se especificaron filtros
   */
  private construirFiltroTipoYEstado(
    tipo?: TipoPersona,
    activo?: boolean,
  ): Prisma.personaWhereInput | null {
    if (!tipo && activo === undefined) {
      return null;
    }

    if (tipo === TipoPersona.DOCENTE) {
      return {
        docente: {
          is: activo !== undefined ? { activo } : {},
        },
      };
    }

    if (tipo === TipoPersona.ESTUDIANTE) {
      return {
        estudiante: {
          some:
            activo !== undefined
              ? this.construirFiltroEstudianteActivo(activo)
              : {},
        },
      };
    }

    if (tipo === TipoPersona.APODERADO) {
      return {
        apoderado: {
          some: {},
        },
      };
    }

    if (activo !== undefined) {
      return {
        OR: [
          { docente: { is: { activo } } },
          {
            estudiante: {
              some: this.construirFiltroEstudianteActivo(activo),
            },
          },
        ],
      };
    }

    return null;
  }

  /**
   * Transforma el registro devuelto por Prisma a la entidad de salida con roles agregados
   * @param registro Registro crudo de persona con sus relaciones de roles
   * @returns Objeto de salida PersonaEntity
   */
  private mapearEntidad(registro: RegistroPersonaConsulta): PersonaEntity {
    const estudiante = registro.estudiante[0] ?? null;
    const apoderado = registro.apoderado[0] ?? null;

    const roles: string[] = [];
    if (registro.docente !== null) {
      roles.push('docente');
    }
    if (estudiante !== null) {
      roles.push('estudiante');
    }
    if (apoderado !== null) {
      roles.push('apoderado');
    }

    return {
      id: registro.id,
      nombres: registro.nombres,
      apellido_paterno: registro.apellido_paterno,
      apellido_materno: registro.apellido_materno,
      dni: registro.dni,
      correo: registro.correo,
      telefono: registro.telefono,
      roles,
      docente: registro.docente,
      estudiante,
      apoderado,
      tiene_cuenta: Boolean(registro.cuenta_usuario),
    };
  }

  /**
   * Obtiene la lista de personas registradas aplicando criterios de busqueda y filtros
   * @param filtro Criterios de busqueda por texto, tipo de rol y estado activo
   * @returns Lista de personas con sus datos personales y los roles asociados
   */
  async listarPersonas(filtro: FiltroPersona): Promise<PersonaEntity[]> {
    const condiciones: Prisma.personaWhereInput[] = [
      { fecha_eliminacion: null },
    ];

    const filtroBusqueda = this.construirFiltroBusqueda(filtro.buscar);
    if (filtroBusqueda !== null) {
      condiciones.push(filtroBusqueda);
    }

    const filtroTipoEstado = this.construirFiltroTipoYEstado(
      filtro.tipo,
      filtro.activo,
    );
    if (filtroTipoEstado !== null) {
      condiciones.push(filtroTipoEstado);
    }

    const where: Prisma.personaWhereInput = { AND: condiciones };

    const registros = await this.prisma.persona.findMany({
      where,
      select: {
        id: true,
        nombres: true,
        apellido_paterno: true,
        apellido_materno: true,
        dni: true,
        correo: true,
        telefono: true,
        docente: {
          select: {
            id: true,
            codigo_docente: true,
            activo: true,
          },
        },
        estudiante: {
          select: {
            id: true,
            codigo_estudiante: true,
            fecha_eliminacion: true,
          },
          orderBy: { fecha_creacion: 'asc' },
          take: 1,
        },
        apoderado: {
          select: {
            id: true,
          },
          orderBy: { fecha_creacion: 'asc' },
          take: 1,
        },
        cuenta_usuario: {
          select: {
            id: true,
          },
        },
      },
      orderBy: [
        { apellido_paterno: 'asc' },
        { apellido_materno: 'asc' },
        { nombres: 'asc' },
      ],
    });

    return registros.map((registro) => this.mapearEntidad(registro));
  }

  /**
   * Busca una persona por su DNI exacto
   * @param dni DNI de 8 dígitos de la persona
   */
  async buscarPorDni(dni: string): Promise<PersonaEntity | null> {
    const registro = await this.prisma.persona.findFirst({
      where: { dni: dni.trim(), fecha_eliminacion: null },
      select: {
        id: true,
        nombres: true,
        apellido_paterno: true,
        apellido_materno: true,
        dni: true,
        correo: true,
        telefono: true,
        docente: {
          select: {
            id: true,
            codigo_docente: true,
            activo: true,
          },
        },
        estudiante: {
          select: {
            id: true,
            codigo_estudiante: true,
            fecha_eliminacion: true,
          },
          orderBy: { fecha_creacion: 'asc' },
          take: 1,
        },
        apoderado: {
          select: {
            id: true,
          },
          orderBy: { fecha_creacion: 'asc' },
          take: 1,
        },
        cuenta_usuario: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!registro) {
      return null;
    }
    return this.mapearEntidad(registro);
  }

  /**
   * Consulta los datos completos del perfil correspondientes a la cuenta autenticada (TR-H14).
   * Solo devuelve la informacion de la persona con la sesion iniciada.
   *
   * @param cuentaUsuarioId Identificador UUID de la cuenta de usuario autenticada (extraido del JWT)
   * @returns Datos personales, correo de acceso y roles asignados en modo lectura
   * @throws NotFoundException si la cuenta o la persona asociada no existen o estan dadas de baja
   */
  async obtenerMiPerfil(cuentaUsuarioId: string): Promise<PerfilUsuarioEntity> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      include: {
        persona: true,
        cuenta_rol: {
          include: { rol: true },
        },
      },
    });

    if (
      !cuenta ||
      !cuenta.persona ||
      cuenta.persona.fecha_eliminacion !== null
    ) {
      throw new NotFoundException('Perfil de usuario no encontrado');
    }

    const roles = cuenta.cuenta_rol
      .map((cr) => cr.rol?.nombre)
      .filter((nombre): nombre is string => Boolean(nombre));

    const fechaNacimiento = cuenta.persona.fecha_nacimiento
      .toISOString()
      .slice(0, 10);

    return {
      id: cuenta.id,
      personaId: cuenta.persona.id,
      nombres: cuenta.persona.nombres,
      apellidoPaterno: cuenta.persona.apellido_paterno,
      apellidoMaterno: cuenta.persona.apellido_materno,
      dni: cuenta.persona.dni,
      fechaNacimiento,
      genero: cuenta.persona.genero,
      correoAcceso: cuenta.correo_acceso,
      roles,
      telefono: cuenta.persona.telefono,
      correo: cuenta.persona.correo,
      direccion: cuenta.persona.direccion,
    };
  }

  /**
   * Modifica exclusivamente los datos de contacto (telefono, correo personal y direccion)
   * de la persona asociada a la sesion actual (TR-H17).
   * Los datos de identidad y los roles permanecen inmutables.
   *
   * @param cuentaUsuarioId Identificador UUID de la cuenta de usuario autenticada
   * @param datos Campos de contacto validados a actualizar
   * @returns Perfil del usuario con los datos actualizados
   * @throws NotFoundException si la cuenta o la persona asociada no existen o estan dadas de baja
   */
  async actualizarMiPerfil(
    cuentaUsuarioId: string,
    datos: DatosActualizacionPerfil,
  ): Promise<PerfilUsuarioEntity> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      select: {
        id: true,
        persona_id: true,
        persona: {
          select: {
            id: true,
            fecha_eliminacion: true,
          },
        },
      },
    });

    if (
      !cuenta ||
      !cuenta.persona ||
      cuenta.persona.fecha_eliminacion !== null
    ) {
      throw new NotFoundException('Perfil de usuario no encontrado');
    }

    const dataActualizacion: Prisma.personaUpdateInput = {
      fecha_modificacion: new Date(),
    };

    if (datos.telefono !== undefined) {
      dataActualizacion.telefono = datos.telefono;
    }
    if (datos.correo !== undefined) {
      dataActualizacion.correo = datos.correo;
    }
    if (datos.direccion !== undefined) {
      dataActualizacion.direccion = datos.direccion;
    }

    await this.prisma.persona.update({
      where: { id: cuenta.persona_id },
      data: dataActualizacion,
    });

    return this.obtenerMiPerfil(cuentaUsuarioId);
  }
}
