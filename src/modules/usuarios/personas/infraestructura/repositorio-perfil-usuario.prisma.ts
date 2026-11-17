import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { PerfilUsuarioEntity } from '../dominio/perfil-usuario.entity.js';
import type { DatosActualizacionPerfil } from '../dominio/persona.types.js';
import { RepositorioPerfilUsuario } from '../dominio/puertos/repositorio-perfil-usuario.js';

/**
 * @author Claudia Fernanda Chauca Polanco
 * @date 07/10/2026
 * @description Lectura del perfil propio y cambio de los datos de contacto de la persona con sesión (TR-H14 y TR-H17).
 */
@Injectable()
export class RepositorioPerfilUsuarioPrisma extends RepositorioPerfilUsuario {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async perfilDeCuenta(cuentaId: string): Promise<PerfilUsuarioEntity | null> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaId },
      include: {
        persona: true,
        cuenta_rol: {
          include: { rol: true },
        },
      },
    });

    if (!cuenta || !cuenta.persona || cuenta.persona.fecha_eliminacion !== null) {
      return null;
    }

    const roles = cuenta.cuenta_rol
      .map((cr) => cr.rol?.nombre)
      .filter((nombre): nombre is string => Boolean(nombre));

    const fechaNacimiento = cuenta.persona.fecha_nacimiento.toISOString().slice(0, 10);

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

  async actualizarContacto(cuentaId: string, datos: DatosActualizacionPerfil): Promise<boolean> {
    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaId },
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

    if (!cuenta || !cuenta.persona || cuenta.persona.fecha_eliminacion !== null) {
      return false;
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
    return true;
  }
}
